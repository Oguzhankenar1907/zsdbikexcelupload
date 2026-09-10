sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageBox",
    "sap/m/SelectDialog",
    "sap/m/StandardListItem",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
], (Controller, JSONModel, MessageBox, SelectDialog, StandardListItem, Filter, FilterOperator) => {
    "use strict";

    return Controller.extend("com.demiroren.golive.zsdbikexcelupload.controller.Main", {
        
        onInit() {
            // Value Help (F4) ekranları için statik JSON verilerimiz
            const oValueHelpData = {
                Bukrs: [
                    { ID: "1800", Name: "DEMİRÖREN YAYINCILIK VE GAZETECİLİK" },
                    { ID: "2000", Name: "HÜRRİYET GAZETECİLİK VE MATBAACILIK" },
                    { ID: "2300", Name: "MİLLİYET GAZETECİLİK VE YAYINCILIK" },
                    { ID: "2600", Name: "VATAN GAZETECİLİK ANONİM ŞİRKETİ" }
                ],
                Vkorg: [
                    { ID: "1800", Name: "DEMİRÖREN YAYINCILIK VE GAZETECİLİK" },
                    { ID: "2000", Name: "HÜRRİYET GAZETECİLİK VE MATBAACILIK" },
                    { ID: "2300", Name: "MİLLİYET GAZETECİLİK VE YAYINCILIK" },
                    { ID: "2600", Name: "VATAN GAZETECİLİK ANONİM ŞİRKETİ" }
                ],
                Vtweg: [
                    { ID: "11", Name: "İNTERNET" }
                ],
                Spart: [
                    { ID: "10", Name: "GENEL" }
                ]
            };

            // Verileri 'vhModel' adıyla View'a bağlıyoruz
            const oModel = new JSONModel(oValueHelpData);
            this.getView().setModel(oModel, "vhModel");
        },

        // Ortak Value Help (Arama Ekranı) Açma Fonksiyonu
        onValueHelpRequest: function (oEvent, sFieldType) {
            const oInput = oEvent.getSource();
            this._oCurrentInput = oInput; // Seçilen değeri geri yazmak için input referansını tutuyoruz

            // Hangi alandan tıklandığına göre başlık belirliyoruz
            const sTitle = sFieldType === "Bukrs" ? "Şirket Kodu Seçimi" : 
                           sFieldType === "Vkorg" ? "Satış Org. Seçimi" :
                           sFieldType === "Vtweg" ? "Dağıtım Kanalı Seçimi" : "Bölüm Seçimi";

            // Dialog nesnesini oluşturuyoruz
            const oSelectDialog = new SelectDialog({
                title: sTitle,
                search: this.onValueHelpSearch.bind(this),
                confirm: this.onValueHelpConfirm.bind(this)
            });

            oSelectDialog.setModel(this.getView().getModel("vhModel"));

            // İlgili JSON dizisini listeye bağlıyoruz
            oSelectDialog.bindAggregation("items", {
                path: "/" + sFieldType,
                template: new StandardListItem({
                    title: "{ID}",
                    description: "{Name}"
                })
            });

            oSelectDialog.open();
        },

        // SelectDialog'da arama yapma
        onValueHelpSearch: function (oEvent) {
            const sValue = oEvent.getParameter("value");
            
            // Hem ID (Örn: 1800) hem de Name (Örn: DEMİRÖREN) alanlarında arama yapıyoruz
            const oFilter = new Filter({
                filters: [
                    new Filter("ID", FilterOperator.Contains, sValue),
                    new Filter("Name", FilterOperator.Contains, sValue)
                ],
                and: false
            });
            
            oEvent.getSource().getBinding("items").filter([oFilter]);
        },

        // SelectDialog'dan bir satır seçildiğinde Input'a formatlı yazma
        onValueHelpConfirm: function (oEvent) {
            const oSelectedItem = oEvent.getParameter("selectedItem");
            
            if (oSelectedItem && this._oCurrentInput) {
                const sId = oSelectedItem.getTitle(); // Örn: 1800
                const sName = oSelectedItem.getDescription(); // Örn: DEMİRÖREN YAYINCILIK...
                
                // Input alanına "1800 - DEMİRÖREN YAYINCILIK..." formatında yazdırıyoruz
                this._oCurrentInput.setValue(`${sId} - ${sName}`);
            }
            
            // İşlem bitince referansı temizliyoruz
            this._oCurrentInput = null;
        },

        // Ekranın altındaki "Git" butonuna basıldığında
        onGoPress: function () {
            const oView = this.getView();
            const sBukrsInputValue = oView.byId("inpBukrs").getValue();
            const sVkorgInputValue = oView.byId("inpVkorg").getValue();
            
            // 1. KONTROL: Zorunlu alanlar boş mu?
            if (!sBukrsInputValue || !sVkorgInputValue) {
                MessageBox.warning("Lütfen Şirket Kodu ve Satış Organizasyonu alanlarını doldurunuz.");
                return;
            }

            // Input'un içinde "1800 - DEMİRÖREN..." yazdığı için tireden öncesini (ID kısmını) alıyoruz
            const sBukrsId = sBukrsInputValue.split(" - ")[0].trim();
            const sVkorgId = sVkorgInputValue.split(" - ")[0].trim();

            // 2. KONTROL: Şirket Kodu ve Satış Organizasyonu eşleşiyor mu?
            if (sBukrsId !== sVkorgId) {
                // Eşleşmiyorsa hata mesajı ver
                MessageBox.error("Şirket Kodu ve Satış Organizasyonu uyuşmamaktadır!!!");
                return;
            }

            // Validasyonlar başarılıysa Excel yükleme (Upload) sayfasına geçiş yap (Routing)
            const oRouter = this.getOwnerComponent().getRouter();
            oRouter.navTo("RouteUpload"); 
        }
    });
});