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
                    { ID: "2600", Name: "VATAN GAZETECİLİK ANONİM ŞİRKETİ" }
                ],
                Vkorg: [
                    { ID: "2000", Name: "HÜRRİYET GAZETECİLİK VE MATBAACILIK" },
                    { ID: "1800", Name: "DEMİRÖREN YAYINCILIK VE GAZETECİLİK ANONİM ŞİRKETİ" },
                    { ID: "2300", Name: "MİLLİYET GAZETECİLİK VE YAYINCILIK ANONİM ŞİRKETİ" },
                    { ID: "2600", Name: "VATAN GAZETECİLİK ANONİM ŞİRKETİ" }
                ],
                Vtweg: [
                    { ID: "11", Name: "İNTERNET" }
                ],
                Spart: [
                    { ID: "10", Name: "GENEL" }
                ]
            };

            const oModel = new JSONModel(oValueHelpData);
            this.getView().setModel(oModel, "vhModel");
        },

        // Ortak Value Help (Arama Ekranı) Açma Fonksiyonu
        onValueHelpRequest: function (oEvent, sFieldType) {
            const oInput = oEvent.getSource();
            this._oCurrentInput = oInput;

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

        // Değer seçildiğinde
        onValueHelpConfirm: function (oEvent) {
            const oSelectedItem = oEvent.getParameter("selectedItem");
            
            if (oSelectedItem && this._oCurrentInput) {
                const sId = oSelectedItem.getTitle();
                const sName = oSelectedItem.getDescription();
                
                this._oCurrentInput.setValue(`${sId} - ${sName}`);
                this._oCurrentInput.setValueState("None");
                this._oCurrentInput.setValueStateText("");
            }
            
            this._oCurrentInput = null;
        },

        // Input değeri değiştikçe hata durumunu temizleme
        onInputChange: function (oEvent) {
            const oInput = oEvent.getSource();
            if (oInput.getValue()) {
                oInput.setValueState("None");
                oInput.setValueStateText("");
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