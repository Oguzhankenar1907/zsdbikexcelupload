
sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/ui/export/Spreadsheet",
    "sap/m/MessageToast",
    "sap/m/MessageBox"
], function (Controller, History, Spreadsheet, MessageToast, MessageBox) {
    "use strict";

    return Controller.extend("com.demiroren.golive.zsdbikexcelupload.controller.Upload", {
        
        onInit: function () {
            // View başlatıldığında gerekli olabilecek model bağlamaları buraya gelecektir.
        },

        onNavBack: function () {
            const oHistory = History.getInstance();
            const sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                // Tarayıcı geçmişinde bir sayfa varsa standart geri git
                window.history.go(-1);
            } else {
                // Yoksa doğrudan Main rotasına (Seçim ekranına) zorla yönlendir
                const oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteMain", {}, true);
            }
        },

        onDownloadTemplatePress: function () {
            // Sütun konfigürasyonlarını getir
            const aColumns = this._getTemplateColumns();
            
            // Şablonda başlıkların altında kullanıcının veri girebilmesi için 1 boş satır bırakıyoruz.
            // Bu sayede satır sayısı (count: 1) belirlenir ve UI5'in "Bilinmeyen satır sayısı" uyarısı engellenir.
            const aData = [{}]; 

            const oSettings = {
                workbook: {
                    columns: aColumns,
                    context: {
                        sheetName: "BIK_Yukleme_Sablonu"
                    }
                },
                dataSource: aData,
                count: aData.length,
                fileName: "BIK_Excel_Sablon.xlsx",
                showProgress: false, // İlerleme popup'ını engeller
                worker: false // Local (client-side) indirme işlemi
            };

            try {
                const oSpreadsheet = new Spreadsheet(oSettings);
                
                // Excel'i oluştur ve indir
                oSpreadsheet.build()
                    .then(function () {
                        MessageToast.show("Şablon başarıyla indirildi.");
                    })
                    .catch(function (oError) {
                        MessageBox.error("Şablon oluşturulurken bir hata meydana geldi: " + oError.message);
                    })
                    .finally(function () {
                        // Bellek sızıntılarını önlemek için spreadsheet nesnesini yok et
                        oSpreadsheet.destroy();
                    });
            } catch (oException) {
                MessageBox.error("Excel kütüphanesi başlatılamadı. Sistemsel bir hata oluştu.");
            }
        },

        _getTemplateColumns: function () {
            // Kolon yapılandırmaları; Excel hücresi tiplerine göre veri formatlanması için
            // type property'leri (string, number, date) SAP standartlarına uygun belirlenmiştir.
            return [
                { label: "Matlup Tipi", property: "MatlupTipi", type: "string", width: 15 },
                { label: "Matlup No", property: "MatlupNo", type: "string", width: 15 },
                { label: "Matlup Tarihi", property: "MatlupTarihi", type: "string", width: 15 },
                { label: "İlan No", property: "IlanNo", type: "string", width: 15 },
                { label: "İlan Veren Müşteri", property: "IlanVerenMusteri", type: "string", width: 25 },
                { label: "İptal?", property: "Iptal", type: "string", width: 10 },
                { label: "Ebat", property: "Ebat", type: "string", width: 10 },
                { label: "Birim Fiyat", property: "BirimFiyat", type: "number", width: 15 },
                { label: "Pb.", property: "Pb", type: "string", width: 10 },
                { label: "Yayın Tarihi", property: "YayinTarihi", type: "string", width: 15 },
                { label: "İlan Bedeli", property: "IlanBedeli", type: "number", width: 15 },
                { label: "Komisyon Oranı", property: "KomisyonOrani", type: "number", width: 15 },
                { label: "Komisyon Bedeli", property: "KomisyonBedeli", type: "number", width: 15 },
                { label: "Satıcı Fatura Matrah", property: "SaticiFaturaMatrah", type: "number", width: 20 },
                { label: "KDV", property: "KDV", type: "number", width: 15 },
                { label: "Tevkifat", property: "Tevkifat", type: "number", width: 15 },
                { label: "Tutar", property: "Tutar", type: "number", width: 15 },
                { label: "Satıcı Fatura Tutarı", property: "SaticiFaturaTutari", type: "number", width: 20 }
            ];
        },

        onUploadPress: function () {
            const oFileUploader = this.byId("fileUploader");
            const aFiles = oFileUploader.getFocusDomRef().files;

            // Boş dosya kontrolü (Validasyon)
            if (!aFiles || aFiles.length === 0) {
                MessageBox.warning("Lütfen yüklemek için bir dosya seçiniz.");
                return;
            }

            const oFile = aFiles[0];
            const oReader = new FileReader();

            // Dosya başarıyla okunduğunda tetiklenecek event
            oReader.onload = function (e) {
                const sData = e.target.result;
                
                // TODO: OData V2/V4 veya XHR API Call entegrasyonu bu satırda yapılacaktır.
                // Binary veri (sData) hazır durumdadır.
                MessageToast.show(oFile.name + " dosyası başarıyla okundu. Yükleme işlemi başlıyor.");
            };

            // Dosya okunurken hata oluşursa
            oReader.onerror = function () {
                MessageBox.error("Dosya okunurken sistemsel bir hata oluştu. Lütfen tekrar deneyiniz.");
            };

            // Dosyayı ABAP backend'in işleyebileceği formata getirmek için oku
            oReader.readAsArrayBuffer(oFile);
        }
    });
});