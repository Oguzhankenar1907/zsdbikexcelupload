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
                count: 0,
                canCreateOrder: false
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
            
            // Eğer siparişler zaten oluşturulmuşsa veya liste boşsa buton pasif olsun
            const bAlreadyCreated = aOrderItems.some(item => !!item.VBELN);
            oOrderModel.setProperty("/canCreateOrder", aOrderItems.length > 0 && !bAlreadyCreated);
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
                        new Filter("MATLUP_TIPI", FilterOperator.Contains, sQuery),
                        new Filter("VBELN", FilterOperator.Contains, sQuery),
                        new Filter("MESSAGE", FilterOperator.Contains, sQuery)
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

            if (!oOrderModel.getProperty("/canCreateOrder")) {
                MessageBox.warning("Bu listedeki kayıtlar için sipariş zaten oluşturulmuştur.");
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
                aItems.forEach((item, index) => {
                    const sTipi = (item.MATLUP_TIPI || "").trim();
                    const sNo = (item.MATLUP_NO || "").trim();
                    const sTarih = (item.MATLUP_TARIHI || "").trim();

                    // Kural: "Resmi" ve "İhale" aynı siparişte birleştirilir, "Aracılık" ayrı tutulur.
                    let sGroupType = sTipi;
                    if (sTipi === "İhale" || sTipi === "Resmi") {
                        sGroupType = "RESMI_IHALE";
                    }

                    let sKey;
                    // Eğer birleştirme kriterlerinden biri boşsa diğer satırlarla birleşmesin (her biri ayrı tekil grup olsun)
                    if (!sTipi || !sNo || !sTarih) {
                        sKey = "UNQ_ORDER_" + (item.UNIQUE_ID || item.Index || (index + 1));
                    } else {
                        // Kriterler eksiksiz doluysa aynı olanları aynı siparişte birleştir
                        sKey = `${sGroupType}_${sNo}_${sTarih}_${sDynamicMusteriNo}`;
                    }

                    if (!mOrders[sKey]) { 
                        mOrders[sKey] = []; 
                    }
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

                    // Resmi veya İhale kontrolü
                    const bIsResmiVeyaIhale = aGroupItems.some(it => {
                        const sT = (it.MATLUP_TIPI || "").trim().toLowerCase();
                        return sT === "ihale" || sT === "i̇hale" || sT === "resmi";
                    });

                    // Satış organizasyonuna göre Belge Türü belirleme:
                    // 2200 için: Resmi / İhale -> ZT06, Aracılık -> ZT07
                    // Diğerleri için: Resmi / İhale -> ZG09, Aracılık -> ZG08
                    if (sSalesOrg === "2200") {
                        sSalesOrderType = bIsResmiVeyaIhale ? "ZT06" : "ZT07";
                    } else {
                        sSalesOrderType = bIsResmiVeyaIhale ? "ZG09" : "ZG08";
                    }

                    sAddCustomerGroup3 = bIsResmiVeyaIhale ? "Z01" : "Z00";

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

                    const parseNumericValue = (val) => {
                        if (val === null || val === undefined || val === "") {
                            return 0;
                        }
                        if (typeof val === "number") {
                            return isNaN(val) ? 0 : val;
                        }
                        let sVal = String(val).trim();
                        if (!sVal) {
                            return 0;
                        }

                        // Binlik ve ondalık ayırıcıları düzelt (Türkçe / Standart formatlar)
                        if (sVal.indexOf(".") !== -1 && sVal.indexOf(",") !== -1) {
                            if (sVal.lastIndexOf(".") < sVal.lastIndexOf(",")) {
                                // "1.234,56" -> binlik nokta, ondalık virgül
                                sVal = sVal.replace(/\./g, "").replace(",", ".");
                            } else {
                                // "1,234.56" -> binlik virgül, ondalık nokta
                                sVal = sVal.replace(/,/g, "");
                            }
                        } else if (sVal.indexOf(",") !== -1) {
                            // "1234,56" -> ondalık virgül
                            sVal = sVal.replace(",", ".");
                        }

                        const num = parseFloat(sVal);
                        return isNaN(num) ? 0 : num;
                    };

                    aGroupItems.forEach((oItem, iIndex) => {
                        const sItemPos = String((iIndex + 1) * 10); 
                        const fQty = parseNumericValue(oItem.KWMENG);
                        const sQty = fQty > 0 ? (Number.isInteger(fQty) ? String(fQty) : fQty.toFixed(2)) : "0";

                        const oItemPayload = {
                            SalesOrderItem: sItemPos,
                            Material: sDynamicMalzeme, 
                            SalesOrderItemText: "www.Posta.Com.tr WWW.POSTA.COM.TR", 
                            MaterialByCustomer: String(oItem.KDMAT || "").trim().substring(0, 35), 
                            PurchaseOrderByShipToParty: oItem.IHREZ, 
                            RequestedQuantity: sQty, 
                            RequestedQuantityUnit: "ADT", 
                            ProductionPlant: sPlant,             
                            ProfitCenter: "TEST", 
                            ProductTaxClassification1: "3",
                            to_PricingElement: { results: [] }
                        };

                        const addCond = (sType, sVal) => {
                            const fVal = parseNumericValue(sVal);
                            if (fVal > 0) {
                                // SAP ConditionRateValue azami 2 ondalık basamak kabul eder
                                oItemPayload.to_PricingElement.results.push({
                                    SalesOrderItem: sItemPos,
                                    ConditionType: sType,
                                    ConditionRateValue: fVal.toFixed(2)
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

                            // 2. Tablo verilerini hata mesajı ile güncelle
                            aGroupItems.forEach((oExcelRow) => {
                                oExcelRow.VBELN = "";
                                oExcelRow.MESSAGE = sErrorMessage;
                            });

                            // 3. Hata mesajını backend / Excel tablosuna yazdırıyoruz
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
                            
                            // 4. Batch isteğini gönder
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
                        
                        // Tablo verilerini sipariş no ve BAŞARILI durumu ile güncelle
                        aGroupItems.forEach((oExcelRow) => {
                            oExcelRow.VBELN = sCreatedSalesOrder;
                            oExcelRow.MESSAGE = "BAŞARILI";
                        });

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

                // Ekranda Sipariş No ve Durum / Mesaj sütunlarının güncellenmesi için modeli yenile
                const oOrderModel = this.getView().getModel("orderModel");
                
                const iSuccessCount = aResults.filter(r => r.status === "fulfilled").length;
                const iErrorCount = aResults.filter(r => r.status === "rejected").length;

                // Başarılı sipariş oluştuktan sonra tekrar gönderimi engellemek için butonu pasif yap
                if (iSuccessCount > 0) {
                    oOrderModel.setProperty("/canCreateOrder", false);
                } else {
                    oOrderModel.setProperty("/canCreateOrder", true);
                }

                if (oOrderModel) {
                    oOrderModel.refresh(true);
                }

                if (iErrorCount === 0) {
                    MessageBox.success(`${iSuccessCount} adet Sipariş başarıyla oluşturuldu.`);
                } else {
                    aResults.filter(r => r.status === "rejected").forEach(err => console.error(err.reason));
                    MessageBox.warning(`${iSuccessCount} başarılı, ${iErrorCount} hatalı sipariş. Konsolu ve tabloyu kontrol edin.`);
                }

            } catch (err) {
                BusyIndicator.hide();
                const oOrderModel = this.getView().getModel("orderModel");
                if (oOrderModel) {
                    oOrderModel.setProperty("/canCreateOrder", true);
                }
                MessageBox.error("Hata: " + (err.message || err));
            }
        },
        
    });
});
