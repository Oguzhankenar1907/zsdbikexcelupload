sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/MessageToast",
    "sap/m/SelectDialog",
    "sap/m/StandardListItem",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], (Controller, JSONModel, MessageBox, MessageToast, SelectDialog, StandardListItem, Filter, FilterOperator) => {
    "use strict";

    return Controller.extend("com.demiroren.golive.zsdbikexcelupload.controller.Main", {
        
        onInit() {
            // Value Help (F4) verileri
            const oValueHelpData = {
                Bukrs: [
                    { ID: "2000", Name: "HÜRRİYET GAZETECİLİK VE MATBAACILIK" },
                    { ID: "1800", Name: "DEMİRÖREN YAYINCILIK VE GAZETECİLİK ANONİM ŞİRKETİ" },
                    { ID: "2300", Name: "MİLLİYET GAZETECİLİK VE YAYINCILIK ANONİM ŞİRKETİ" },
                    { ID: "2600", Name: "VATAN GAZETECİLİK ANONİM ŞİRKETİ" },
                    { ID: "2200", Name: "MES TELEVİZYON VE RADYO YAYINCILIK ANONİM ŞİRKETİ" }
                ],
                Vkorg: [
                    { ID: "2000", Name: "HÜRRİYET GAZETECİLİK VE MATBAACILIK" },
                    { ID: "1800", Name: "DEMİRÖREN YAYINCILIK VE GAZETECİLİK ANONİM ŞİRKETİ" },
                    { ID: "2300", Name: "MİLLİYET GAZETECİLİK VE YAYINCILIK ANONİM ŞİRKETİ" },
                    { ID: "2600", Name: "VATAN GAZETECİLİK ANONİM ŞİRKETİ" },
                    { ID: "2200", Name: "Mes TV-CNN Yurtiçi" }
                ],
                Vtweg: [
                    { ID: "11", Name: "İNTERNET" },
                    { ID: "32", Name: "DİJİTAL" }
                ],
                Spart: [
                    { ID: "10", Name: "GENEL" }
                ]
            };

            const oModel = new JSONModel(oValueHelpData);
            this.getView().setModel(oModel, "vhModel");
        },

        // Bukrs -> Vkorg, Vtweg, Spart Otomatik Eşleşme Verileri
        _mOrgMapping: {
            "1800": {
                vkorg: "1800 - DEMİRÖREN YAYINCILIK VE GAZETECİLİK ANONİM ŞİRKETİ",
                vtweg: "11 - İNTERNET",
                spart: "10 - GENEL"
            },
            "2000": {
                vkorg: "2000 - HÜRRİYET GAZETECİLİK VE MATBAACILIK",
                vtweg: "11 - İNTERNET",
                spart: "10 - GENEL"
            },
            "2200": {
                vkorg: "2200 - Mes TV-CNN Yurtiçi",
                vtweg: "32 - DİJİTAL",
                spart: "10 - GENEL"
            },
            "2300": {
                vkorg: "2300 - MİLLİYET GAZETECİLİK VE YAYINCILIK ANONİM ŞİRKETİ",
                vtweg: "11 - İNTERNET",
                spart: "10 - GENEL"
            },
            "2600": {
                vkorg: "2600 - VATAN GAZETECİLİK ANONİM ŞİRKETİ",
                vtweg: "11 - İNTERNET",
                spart: "10 - GENEL"
            }
        },

        // Ortak Value Help (Arama Ekranı) Açma Fonksiyonu
        onValueHelpRequest: function (oEvent, sFieldType) {
            const oInput = oEvent.getSource();
            this._oCurrentInput = oInput;
            this._sCurrentFieldType = sFieldType;

            let sTitle = "Bölüm Seçimi";
            if (sFieldType === "Bukrs") {
                sTitle = "Şirket Kodu Seçimi";
            } else if (sFieldType === "Vkorg") {
                sTitle = "Satış Org. Seçimi";
            } else if (sFieldType === "Vtweg") {
                sTitle = "Dağıtım Kanalı Seçimi";
            }

            const oSelectDialog = new SelectDialog({
                title: sTitle,
                search: this.onValueHelpSearch.bind(this),
                confirm: this.onValueHelpConfirm.bind(this),
                cancel: function () {
                    this._oCurrentInput = null;
                    this._sCurrentFieldType = null;
                }.bind(this)
            });

            oSelectDialog.setModel(this.getView().getModel("vhModel"));

            oSelectDialog.bindAggregation("items", {
                path: "/" + sFieldType,
                template: new StandardListItem({
                    title: "{ID}",
                    description: "{Name}",
                    info: sFieldType === "Bukrs" || sFieldType === "Vkorg" ? "Grup Şirketi" : ""
                })
            });

            oSelectDialog.open();
        },

        // SelectDialog arama
        onValueHelpSearch: function (oEvent) {
            const sValue = oEvent.getParameter("value");
            
            const oFilter = new Filter({
                filters: [
                    new Filter("ID", FilterOperator.Contains, sValue),
                    new Filter("Name", FilterOperator.Contains, sValue)
                ],
                and: false
            });
            
            oEvent.getSource().getBinding("items").filter([oFilter]);
        },

        // Şirket Kodu seçildiğinde bağlı organizasyon alanlarını doldur
        _autoFillOrgFields: function (sBukrsId) {
            const oView = this.getView();
            const oVkorgInput = oView.byId("inpVkorg");
            const oVtwegInput = oView.byId("inpVtweg");
            const oSpartInput = oView.byId("inpSpart");

            const oOrgData = this._mOrgMapping[sBukrsId];
            if (oOrgData) {
                if (oVkorgInput) {
                    oVkorgInput.setValue(oOrgData.vkorg);
                    oVkorgInput.setValueState("None");
                    oVkorgInput.setValueStateText("");
                }
                if (oVtwegInput) {
                    oVtwegInput.setValue(oOrgData.vtweg);
                    oVtwegInput.setValueState("None");
                    oVtwegInput.setValueStateText("");
                }
                if (oSpartInput) {
                    oSpartInput.setValue(oOrgData.spart);
                    oSpartInput.setValueState("None");
                    oSpartInput.setValueStateText("");
                }
            }
        },

        // Değer seçildiğinde
        onValueHelpConfirm: function (oEvent) {
            const oSelectedItem = oEvent.getParameter("selectedItem");
            
            if (oSelectedItem && this._oCurrentInput) {
                const sId = oSelectedItem.getTitle();
                const sName = oSelectedItem.getDescription();
                
                this._oCurrentInput.setValue(`${sId} - ${sName}`);
                this._oCurrentInput.setValueState("None");
                this._oCurrentInput.setValueStateText("");

                // Şirket Kodu seçildiyse ilgili alanları otomatik doldur
                if (this._sCurrentFieldType === "Bukrs" || this._oCurrentInput.getId().endsWith("inpBukrs")) {
                    this._autoFillOrgFields(sId);
                }
            }
            
            this._oCurrentInput = null;
            this._sCurrentFieldType = null;
        },

        // Input değeri değiştikçe hata durumunu temizleme ve otomatik doldurma
        onInputChange: function (oEvent) {
            const oInput = oEvent.getSource();
            const sValue = (oInput.getValue() || "").trim();
            const oView = this.getView();

            if (sValue) {
                oInput.setValueState("None");
                oInput.setValueStateText("");

                if (oInput.getId().endsWith("inpBukrs")) {
                    const sBukrsId = sValue.split(" - ")[0].trim();
                    if (this._mOrgMapping[sBukrsId]) {
                        this._autoFillOrgFields(sBukrsId);
                    }
                }
            } else {
                if (oInput.getId().endsWith("inpBukrs")) {
                    const oVkorgInput = oView.byId("inpVkorg");
                    const oVtwegInput = oView.byId("inpVtweg");
                    const oSpartInput = oView.byId("inpSpart");
                    if (oVkorgInput) oVkorgInput.setValue("");
                    if (oVtwegInput) oVtwegInput.setValue("");
                    if (oSpartInput) oSpartInput.setValue("");
                }
            }
        },

        // Formu temizle
        onResetPress: function () {
            const oView = this.getView();
            const aInputs = [
                oView.byId("inpBukrs"),
                oView.byId("inpVkorg"),
                oView.byId("inpVtweg"),
                oView.byId("inpSpart")
            ];

            aInputs.forEach((oInput) => {
                if (oInput) {
                    oInput.setValue("");
                    oInput.setValueState("None");
                    oInput.setValueStateText("");
                }
            });

            MessageToast.show("Form alanları temizlendi.");
        },

        // Yardım butonu
        onHelpPress: function () {
            MessageBox.information(
                "Bu portal Basın İlan Kurumu (BİK) satış verilerinin Excel formatında yüklenmesi amacıyla hazırlanmıştır.\n\n" +
                "1. Adım: Şirket Kodu ve Satış Organizasyonunu seçiniz.\n" +
                "2. Adım: Devam butonuna basarak Excel yükleme ve önizleme ekranına geçiniz.",
                {
                    title: "BİK Excel Yükleme Rehberi"
                }
            );
        },

        // Excel yükleme adımına geçiş
        onGoPress: function () {
            const oView = this.getView();
            const oBukrsInput = oView.byId("inpBukrs");
            const oVkorgInput = oView.byId("inpVkorg");
            const oVtwegInput = oView.byId("inpVtweg");
            const oSpartInput = oView.byId("inpSpart");

            const sBukrsValue = oBukrsInput.getValue().trim();
            const sVkorgValue = oVkorgInput.getValue().trim();

            let bValid = true;

            // Şirket Kodu Kontrolü
            if (!sBukrsValue) {
                oBukrsInput.setValueState("Error");
                oBukrsInput.setValueStateText("Şirket kodu alanı zorunludur.");
                bValid = false;
            } else {
                oBukrsInput.setValueState("None");
            }

            // Satış Org Kontrolü
            if (!sVkorgValue) {
                oVkorgInput.setValueState("Error");
                oVkorgInput.setValueStateText("Satış organizasyonu alanı zorunludur.");
                bValid = false;
            } else {
                oVkorgInput.setValueState("None");
            }

            if (!bValid) {
                MessageBox.warning("Lütfen zorunlu alanları (Şirket Kodu ve Satış Organizasyonu) doldurunuz.");
                return;
            }

            // ID Eşleşme Kontrolü
            const sBukrsId = sBukrsValue.split(" - ")[0].trim();
            const sVkorgId = sVkorgValue.split(" - ")[0].trim();

            if (sBukrsId !== sVkorgId) {
                oBukrsInput.setValueState("Error");
                oVkorgInput.setValueStateText("Seçilen Şirket Kodu ile Satış Organizasyonu uyuşmalıdır.");
                oVkorgInput.setValueState("Error");
                MessageBox.error("Şirket Kodu ve Satış Organizasyonu uyuşmamaktadır! Lütfen aynı şirkete ait organizasyonu seçiniz.");
                return;
            }

            // Global appModel'e seçilen organizasyon bilgilerini aktar
            const oAppModel = this.getOwnerComponent().getModel("appModel");
            if (oAppModel) {
                oAppModel.setProperty("/selectedOrg", {
                    bukrs: sBukrsId,
                    bukrsText: sBukrsValue,
                    vkorg: sVkorgId,
                    vkorgText: sVkorgValue,
                    vtweg: oVtwegInput.getValue().trim(),
                    spart: oSpartInput.getValue().trim()
                });
            }

            // RouteUpload ekranına geçiş
            const oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteUpload");
        }
    });
});