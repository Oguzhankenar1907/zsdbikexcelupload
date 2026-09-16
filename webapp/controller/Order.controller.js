sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/ui/core/BusyIndicator",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], function (Controller, History, JSONModel, MessageBox, BusyIndicator, Filter, FilterOperator) {
    "use strict";

    return Controller.extend("com.demiroren.golive.zsdbikexcelupload.controller.Order", {

        onInit: function () {
            const oOrderModel = new JSONModel({
                items: [],
                count: 0
            });
            this.getView().setModel(oOrderModel, "orderModel");

            const oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("RouteOrder").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            const oAppModel = this.getOwnerComponent().getModel("appModel");
            const aPayload = (oAppModel && oAppModel.getProperty("/orderPayload")) || [];

            const aOrderItems = aPayload.map((item, idx) => {
                return Object.assign({}, item, {
                    Index: idx + 1
                });
            });

            const oOrderModel = this.getView().getModel("orderModel");
            oOrderModel.setProperty("/items", aOrderItems);
            oOrderModel.setProperty("/count", aOrderItems.length);
        },

        onNavBack: function () {
            const oHistory = History.getInstance();
            const sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                window.history.go(-1);
            } else {
                const oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteUpload", {}, true);
            }
        },

        // Tabloda arama
        onSearchOrder: function (oEvent) {
            const sQuery = oEvent.getParameter("newValue") || "";
            const oTable = this.byId("orderTable");
            const oBinding = oTable.getBinding("items");

            if (!oBinding) {
                return;
            }

            if (sQuery) {
                const oFilter = new Filter({
                    filters: [
                        new Filter("IHREZ", FilterOperator.Contains, sQuery),
                        new Filter("KDMAT", FilterOperator.Contains, sQuery),
                        new Filter("MATLUP_NO", FilterOperator.Contains, sQuery),
                        new Filter("MATLUP_TIPI", FilterOperator.Contains, sQuery)
                    ],
                    and: false
                });
                oBinding.filter([oFilter]);
            } else {
                oBinding.filter([]);
            }
        },

        // Sipariş Oluşturma Aksiyonu
        onCreateOrderPress: function () {
            const oOrderModel = this.getView().getModel("orderModel");
            const aItems = oOrderModel.getProperty("/items") || [];

            if (aItems.length === 0) {
                MessageBox.warning("Sipariş oluşturulacak veri bulunamadı.");
                return;
            }

            const iCount = aItems.length;

            MessageBox.confirm(
                "Listedeki " + iCount + " adet kayıt için SD Satış Siparişi oluşturulacaktır.\n\nİşlemi onaylıyor musunuz?",
                {
                    title: "Sipariş Onayı",
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    emphasizedAction: MessageBox.Action.YES,
                    onClose: (sAction) => {
                        if (sAction === MessageBox.Action.YES) {
                            this._executeOrderCreation(aItems);
                        }
                    }
                }
            );
        },
        _executeOrderCreation: async function (aItems) {
            BusyIndicator.show(0);

            try {
                // Global App Model'den giriş ekranı seçimlerini alıyoruz
                const oAppModel = this.getOwnerComponent().getModel("appModel");
                const oSelectedOrg = (oAppModel && oAppModel.getProperty("/selectedOrg")) || {};
                
                // Seçimlerden gelen "11 - İNTERNET" gibi verilerin sadece kod kısımlarını (11) alıyoruz
                const sSalesOrg = (oSelectedOrg.vkorg || "").split("-")[0].trim(); 
                const sDistChannel = (oSelectedOrg.vtweg || "").split("-")[0].trim(); 
                const sDivision = (oSelectedOrg.spart || "").split("-")[0].trim(); 
                const sPlant = (oSelectedOrg.bukrs || "").split("-")[0].trim(); 

                if (!sSalesOrg || !sDistChannel || !sDivision || !sPlant) {
                    BusyIndicator.hide();
                    MessageBox.error("Organizasyon verileri eksik. Lütfen giriş ekranına dönüp eksiksiz seçim yapınız.");
                    return;
                }

                // =========================================================================
                // ADIM 0: BAKIM TABLOLARINDAN DİNAMİK VERİ ÇEKİMİ (MÜŞTERİ & MALZEME)
                // =========================================================================
                const oDefaultModel = this.getView().getModel(); 
                let sDynamicMusteriNo = ""; 
                let sDynamicMalzeme = ""; 

                try {
                    // TABLO ADI ORİJİNAL, ALAN ADI: Kunnr
                    const oMusteriBind = oDefaultModel.bindList("/ZC_SDT_BIK_MUSTER"); 
                    const aMusteriCtx = await oMusteriBind.requestContexts(0, 1);
                    if (aMusteriCtx && aMusteriCtx.length > 0) {
                        sDynamicMusteriNo = aMusteriCtx[0].getProperty("Kunnr"); // <-- Sadece baş harfi büyük
                    }

                    // TABLO ADI ORİJİNAL, FİLTRE VE ALAN ADI: Bukrs, Matnr
                    const oMalzemeBind = oDefaultModel.bindList("/ZC_SDT_BIK_MALZEM", null, null, [ 
                        new Filter("Bukrs", FilterOperator.EQ, sPlant) // <-- Sadece baş harfi büyük
                    ]);
                    const aMalzemeCtx = await oMalzemeBind.requestContexts(0, 1);
                    if (aMalzemeCtx && aMalzemeCtx.length > 0) {
                        sDynamicMalzeme = aMalzemeCtx[0].getProperty("Matnr"); // <-- Sadece baş harfi büyük
                    }
                } catch (e) {
                    console.error("Bakım tabloları okunamadı:", e);
                }

                if (!sDynamicMusteriNo || !sDynamicMalzeme) {
                    BusyIndicator.hide();
                    MessageBox.error(`Bakım tablolarında Müşteri veya Şirket Koduna (${sPlant}) ait Malzeme tanımı bulunamadı!`);
                    return; 
                }
                // =========================================================================

                // 1. ADIM: Verileri Gruplama
                const mOrders = {};
                aItems.forEach((item) => {
                    // Gruplama için müşteri numarasını dinamik değerden alıyoruz
                    const sKey = `${item.MATLUP_TIPI}_${item.MATLUP_NO}_${item.MATLUP_TARIHI}_${sDynamicMusteriNo}`;
                    if (!mOrders[sKey]) { mOrders[sKey] = []; }
                    mOrders[sKey].push(item);
                });

                // API BİLGİLERİ VE KİMLİK DOĞRULAMA (Basic Auth)
                const sBaseUrl = "/sap/opu/odata/sap/API_SALES_ORDER_SRV/";
                const sUsername = "SERVICE_INTEGRATION";
                const sPassword = "7abe26adcc2bbe1759c2f661445d934c2e75dac3492b8431251fcb9ff760478f";
                const sAuthToken = "Basic " + btoa(sUsername + ":" + sPassword);

                // 2. ADIM: GET ile CSRF Token Alma
                const oTokenResponse = await fetch(sBaseUrl, {
                    method: "GET",
                    headers: {
                        "Authorization": sAuthToken,
                        "x-csrf-token": "fetch"
                    }
                });

                if (!oTokenResponse.ok) {
                    throw new Error("CSRF Token alınamadı! HTTP Durumu: " + oTokenResponse.status);
                }

                const sCsrfToken = oTokenResponse.headers.get("x-csrf-token");
                const aOrderPromises = [];

                // 3. ADIM: Her Grup İçin Payload Oluşturma ve POST İsteği Atma
                Object.keys(mOrders).forEach((sGroupKey) => {
                    const aGroupItems = mOrders[sGroupKey];
                    const oHeaderItem = aGroupItems[0]; 

                    let sSalesOrderType = "";
                    let sAddCustomerGroup3 = "";

                    switch (oHeaderItem.MATLUP_TIPI) {
                        case "İhale":
                        case "Resmi":
                            sSalesOrderType = "ZG09";
                            sAddCustomerGroup3 = oHeaderItem.MATLUP_TIPI === "İhale" ? "Z02" : "Z01";
                            break;
                        default:
                            sSalesOrderType = "ZG08";
                            sAddCustomerGroup3 = "Z00";
                    }

                    const formatToISO = (sDate) => {
                        if (!sDate) return null;
                        const aParts = sDate.split(".");
                        if (aParts.length === 3) {
                            return `${aParts[2]}-${aParts[1]}-${aParts[0]}T00:00:00`;
                        }
                        return sDate;
                    };

                    const oPayload = {
                        SalesOrder: "",
                        SalesOrderType: sSalesOrderType,
                        SalesOrganization: sSalesOrg,          
                        DistributionChannel: sDistChannel,     
                        OrganizationDivision: sDivision,       
                        SoldToParty: sDynamicMusteriNo, // Dinamik Müşteri
                        SalesOrderDate: formatToISO(oHeaderItem.MATLUP_TARIHI),
                        TransactionCurrency: oHeaderItem.WAERK || "TRY",
                        PurchaseOrderByCustomer: oHeaderItem.MATLUP_NO,
                        CustomerPurchaseOrderDate: formatToISO(oHeaderItem.MATLUP_TARIHI),
                        AdditionalCustomerGroup3: sAddCustomerGroup3,
                        AdditionalCustomerGroup2: "Z07", 
                        BillingDocumentDate: formatToISO(oHeaderItem.YAYINTARIHI),
                        to_Item: { results: [] },
                        to_Partner: {
                            results: [
                                { PartnerFunction: "SP", Customer: sDynamicMusteriNo }, // Dinamik Müşteri
                                { PartnerFunction: "BP", Customer: sDynamicMusteriNo }, // Dinamik Müşteri
                                { PartnerFunction: "PY", Customer: sDynamicMusteriNo }  // Dinamik Müşteri
                            ]
                        }
                    };

                    aGroupItems.forEach((oItem, iIndex) => {
                        const sItemPos = String((iIndex + 1) * 10); 
                        const oItemPayload = {
                            SalesOrderItem: sItemPos,
                            Material: sDynamicMalzeme, 
                            SalesOrderItemText: "www.Posta.Com.tr WWW.POSTA.COM.TR", 
                            MaterialByCustomer: oItem.KDMAT, 
                            PurchaseOrderByShipToParty: oItem.IHREZ, 
                            RequestedQuantity: oItem.KWMENG ? String(parseFloat(oItem.KWMENG)) : "0", 
                            RequestedQuantityUnit: "PCE", 
                            ProductionPlant: sPlant,             
                            ProfitCenter: "TEST", 
                            ProductTaxClassification1: "3",
                            to_PricingElement: { results: [] }
                        };

                        
                        const addCond = (sType, sVal) => {
                            if (sVal && parseFloat(sVal) > 0) {
                                oItemPayload.to_PricingElement.results.push({
                                    SalesOrderItem: sItemPos,
                                    ConditionType: sType,
                                    ConditionRateValue: String(parseFloat(sVal))
                                });
                            }
                        };

                        
                        addCond("ZB00", oItem.ZB00);  // Birim Fiyat
                        addCond("ZBIL", oItem.ZBIL);  // İlan Bedeli
                        addCond("ZBKO", oItem.ZBKO);  // Komisyon Oranı
                        addCond("ZBKT", oItem.ZBKT);  // Komisyon Bedeli
                        addCond("ZBFM", oItem.ZBFM);  // Satıcı Fatura Matrah
                        // addCond("ZMWS", oItem.KDV);   // KDV
                        addCond("ZTTR", oItem.TUTAR); // Tutar
                        addCond("ZSFT", oItem.SATICIFATURATUTARI); // Satıcı Fatura Tutarı
                        
                        oPayload.to_Item.results.push(oItemPayload);
                    });

                    console.log("----- GÖNDERİLECEK TEMİZ PAYLOAD -----", oPayload);

                    // FETCH İLE POST İŞLEMİ (Aldığımız CSRF Token ile)
                    const pCreate = fetch(sBaseUrl + "A_SalesOrder", {
                        method: "POST",
                        headers: {
                            "Authorization": sAuthToken,
                            "x-csrf-token": sCsrfToken,
                            "Content-Type": "application/json",
                            "Accept": "application/json"
                        },
                        body: JSON.stringify(oPayload)
                    }).then(async (response) => {
                        
                        if (!response.ok) {
                            const errorText = await response.text();
                            
                            // 1. OData hatasını parse edip temiz mesajı alıyoruz
                            let sErrorMessage = errorText;
                            try {
                                const oParsedError = JSON.parse(errorText);
                                if (oParsedError.error && oParsedError.error.message && oParsedError.error.message.value) {
                                    sErrorMessage = oParsedError.error.message.value;
                                }
                            } catch (e) {
                                // JSON parse edilemezse ham metni kullan
                            }

                            // 2. Hata mesajını backend / Excel tablosuna yazdırıyoruz
                            const oDefaultModel = this.getView().getModel();
                            const sUpdateGroupId = "updateExcelErr_" + Date.now(); 
                            
                            const aUpdatePromises = aGroupItems.map((oExcelRow) => {
                                if (oExcelRow.UNIQUE_ID && oExcelRow.ITEM_ID) {
                                    const sPath = `/ZR_SDT_EXCEL_UPLOAD(UNIQUE_ID=${oExcelRow.UNIQUE_ID},ITEM_ID='${oExcelRow.ITEM_ID}')`;
                                    const oContextBinding = oDefaultModel.bindContext(sPath, null, { $$updateGroupId: sUpdateGroupId });
                                    
                                    return oContextBinding.requestObject().then(() => {
                                        const oBoundContext = oContextBinding.getBoundContext();
                                        // Mesajı tabloya set et (çok uzunsa ilk 255 karakteri al ki backend patlamasın)
                                        oBoundContext.setProperty("MESSAGE", sErrorMessage.substring(0, 255));
                                    }).catch((e) => {
                                        console.error("Hata satırı güncellenemedi:", sPath, e);
                                    });
                                }
                                return Promise.resolve();
                            });
                            
                            // 3. Batch isteğini gönder
                            Promise.all(aUpdatePromises).then(() => {
                                oDefaultModel.submitBatch(sUpdateGroupId).then(() => {
                                    console.log("Excel tablosuna hata yazıldı:", sErrorMessage);
                                });
                            });

                            // MessageBox'ın yakalaması için temizlenmiş hatayı fırlatıyoruz
                            throw new Error(sErrorMessage);
                        }
                        
                        // ==========================================================
                        // BAŞARILI DURUM (Mevcut kodun)
                        // ==========================================================
                        const oResultData = await response.json();
                        const sCreatedSalesOrder = oResultData.d && oResultData.d.SalesOrder ? oResultData.d.SalesOrder : "";
                        
                        if (sCreatedSalesOrder) {
                            const oDefaultModel = this.getView().getModel();
                            const sUpdateGroupId = "updateExcel_" + Date.now(); 
                            
                            const aUpdatePromises = aGroupItems.map((oExcelRow) => {
                                if (oExcelRow.UNIQUE_ID && oExcelRow.ITEM_ID) {
                                    const sPath = `/ZR_SDT_EXCEL_UPLOAD(UNIQUE_ID=${oExcelRow.UNIQUE_ID},ITEM_ID='${oExcelRow.ITEM_ID}')`;
                                    const oContextBinding = oDefaultModel.bindContext(sPath, null, { $$updateGroupId: sUpdateGroupId });
                                    
                                    return oContextBinding.requestObject().then(() => {
                                        const oBoundContext = oContextBinding.getBoundContext();
                                        oBoundContext.setProperty("VBELN", sCreatedSalesOrder);
                                        oBoundContext.setProperty("MESSAGE", "BAŞARILI");
                                    }).catch((e) => {
                                        console.error("Satır güncellenemedi:", sPath, e);
                                    });
                                }
                                return Promise.resolve();
                            });
                            
                            Promise.all(aUpdatePromises).then(() => {
                                oDefaultModel.submitBatch(sUpdateGroupId).then(() => {
                                    console.log("Excel tablosu güncellendi. VBELN:", sCreatedSalesOrder);
                                });
                            });
                        }
                        
                        return oResultData;
                    });

                    aOrderPromises.push(pCreate);
                }); // Döngü sonu

                // 4. ADIM: Tüm İşlemleri Bekleme
                const aResults = await Promise.allSettled(aOrderPromises);
                BusyIndicator.hide();

                const iSuccessCount = aResults.filter(r => r.status === "fulfilled").length;
                const iErrorCount = aResults.filter(r => r.status === "rejected").length;

                if (iErrorCount === 0) {
                    MessageBox.success(`${iSuccessCount} adet Sipariş başarıyla oluşturuldu.`);
                } else {
                    aResults.filter(r => r.status === "rejected").forEach(err => console.error(err.reason));
                    MessageBox.warning(`${iSuccessCount} başarılı, ${iErrorCount} hatalı sipariş. Konsolu kontrol edin.`);
                }

            } catch (err) {
                BusyIndicator.hide();
                MessageBox.error("Hata: " + (err.message || err));
            }
        },
        
    });
});
