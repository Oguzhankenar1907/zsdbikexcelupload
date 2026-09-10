sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/ui/export/Spreadsheet",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/BusyIndicator",
    "com/demiroren/golive/zsdbikexcelupload/libs/xlsx.full.min"
], function (Controller, History, Spreadsheet, MessageToast, MessageBox, BusyIndicator) {
    "use strict";

    return Controller.extend("com.demiroren.golive.zsdbikexcelupload.controller.Upload", {
        
        onInit: function () {
            this._oSelectedFile = null;
        },

        onNavBack: function () {
            const oHistory = History.getInstance();
            const sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                window.history.go(-1);
            } else {
                const oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteMain", {}, true);
            }
        },

        onFileChange: function (oEvent) {
            const aFiles = oEvent.getParameter("files");
            if (aFiles && aFiles.length > 0) {
                this._oSelectedFile = aFiles[0];
            } else {
                this._oSelectedFile = null;
            }
        },

        /**
         * Standart Excel şablonunu oluşturur ve indirir.
         */
        onDownloadTemplatePress: function () {
            const aColumns = this._getTemplateColumns();
            // Şablonda başlıkların altına örnek/boş satır eklenerek uyarısız indirilmesi sağlanır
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
                showProgress: false,
                worker: false
            };

            try {
                const oSpreadsheet = new Spreadsheet(oSettings);
                
                oSpreadsheet.build()
                    .then(function () {
                        MessageToast.show("Şablon başarıyla indirildi.");
                    })
                    .catch(function (oError) {
                        MessageBox.error("Şablon oluşturulurken bir hata meydana geldi: " + oError.message);
                    })
                    .finally(function () {
                        oSpreadsheet.destroy();
                    });
            } catch (oException) {
                MessageBox.error("Excel şablonu oluşturulamadı.");
            }
        },

        /**
         * Excel şablonu sütun başlıkları ve tipleri
         */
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

        /**
         * Seçilen Excel dosyasını okur, CDS alanlarına eşler ve tek bir OData V4 Batch içinde kaydeder.
         */
        onUploadPress: async function () {
            const oFileUploader = this.byId("fileUploader");
            let oFile = this._oSelectedFile;

            if (!oFile) {
                const oDomRef = oFileUploader.getFocusDomRef();
                if (oDomRef && oDomRef.files && oDomRef.files.length > 0) {
                    oFile = oDomRef.files[0];
                }
            }

            if (!oFile) {
                MessageBox.warning("Lütfen yüklemek için bir Excel dosyası (.xlsx, .xls) seçiniz.");
                return;
            }

            const oXLSX = window.XLSX;
            if (!oXLSX) {
                MessageBox.error("Excel okuma kütüphanesi yüklenemedi. Lütfen sayfayı yenileyip tekrar deneyiniz.");
                return;
            }

            const oReader = new FileReader();

            oReader.onload = async (e) => {
                try {
                    BusyIndicator.show(0);
                    const data = new Uint8Array(e.target.result);
                    const workbook = oXLSX.read(data, { type: "array" });

                    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
                        BusyIndicator.hide();
                        MessageBox.error("Excel dosyası içinde okunabilir sayfa bulunamadı.");
                        return;
                    }

                    const firstSheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[firstSheetName];
                    const aRawData = oXLSX.utils.sheet_to_json(worksheet, { defval: "", raw: false });

                    if (!aRawData || aRawData.length === 0) {
                        BusyIndicator.hide();
                        MessageBox.warning("Seçilen Excel dosyasında veri satırı bulunamadı.");
                        return;
                    }

                    // Excel Sütunlarını CDS / OData alanlarına eşleme (Mapping)
                    // Hem şablon etiketlerini ("İlan No", "İlan Veren Müşteri" vb.) hem de teknik adları destekler
                    const aPayload = aRawData.map((row) => {
                        return {
                            MATLUP_TIPI:        String(row["Matlup Tipi"] ?? row["MATLUP_TIPI"] ?? row["MatlupTipi"] ?? "").trim(),
                            MATLUP_NO:          String(row["Matlup No"] ?? row["MATLUP_NO"] ?? row["MatlupNo"] ?? "").trim(),
                            MATLUP_TARIHI:      String(row["Matlup Tarihi"] ?? row["MATLUP_TARIHI"] ?? row["MatlupTarihi"] ?? "").trim(),
                            IHREZ:              String(row["İlan No"] ?? row["Ilan No"] ?? row["ILAN_NO"] ?? row["IlanNo"] ?? row["IHREZ"] ?? "").trim(),
                            KDMAT:              String(row["İlan Veren Müşteri"] ?? row["Ilan Veren Musteri"] ?? row["MUSTERI_NO"] ?? row["IlanVerenMusteri"] ?? row["KDMAT"] ?? "").trim(),
                            IPTAL:              String(row["İptal?"] ?? row["Iptal?"] ?? row["İptal"] ?? row["Iptal"] ?? row["IPTAL"] ?? "").trim(),
                            KWMENG:             String(row["Ebat"] ?? row["EBAT"] ?? row["KWMENG"] ?? "").trim(),
                            ZB00:               String(row["Birim Fiyat"] ?? row["BIRIM_FIYAT"] ?? row["BirimFiyat"] ?? row["ZB00"] ?? "").trim(),
                            WAERK:              String(row["Pb."] ?? row["Pb"] ?? row["PARA_BIRIMI"] ?? row["Para Birimi"] ?? row["WAERK"] ?? "").trim(),
                            YAYINTARIHI:        String(row["Yayın Tarihi"] ?? row["Yayin Tarihi"] ?? row["YAYINTARIHI"] ?? row["YayinTarihi"] ?? "").trim(),
                            ZBIL:               String(row["İlan Bedeli"] ?? row["Ilan Bedeli"] ?? row["ILAN_BEDELI"] ?? row["IlanBedeli"] ?? row["ZBIL"] ?? "").trim(),
                            ZBKO:               String(row["Komisyon Oranı"] ?? row["Komisyon Orani"] ?? row["KOMISYON_ORANI"] ?? row["KomisyonOrani"] ?? row["ZBKO"] ?? "").trim(),
                            ZBKT:               String(row["Komisyon Bedeli"] ?? row["KOMISYON_BEDELI"] ?? row["KomisyonBedeli"] ?? row["ZBKT"] ?? "").trim(),
                            ZBFM:               String(row["Satıcı Fatura Matrah"] ?? row["Satici Fatura Matrah"] ?? row["SATICIFATURAMATRAH"] ?? row["SaticiFaturaMatrah"] ?? row["ZBFM"] ?? "").trim(),
                            KDV:                String(row["KDV"] ?? row["Kdv"] ?? "").trim(),
                            TEVKIFAT:           String(row["Tevkifat"] ?? row["TEVKIFAT"] ?? "").trim(),
                            TUTAR:              String(row["Tutar"] ?? row["TUTAR"] ?? "").trim(),
                            SATICIFATURATUTARI: String(row["Satıcı Fatura Tutarı"] ?? row["Satici Fatura Tutari"] ?? row["SATICIFATURATUTARI"] ?? row["SaticiFaturaTutari"] ?? "").trim()
                        };
                    }).filter((item) => {
                        // Tamamen boş satırları filtrele
                        return Object.values(item).some((val) => val !== "");
                    });

                    if (aPayload.length === 0) {
                        BusyIndicator.hide();
                        MessageBox.warning("Excel dosyasında geçerli veri satırı bulunamadı.");
                        return;
                    }

                    // OData V4 Model üzerinden Tekil Batch Grubu ile Backend'e gönderim
                    const oModel = this.getView().getModel();
                    const sGroupId = "excelUploadGroup_" + Date.now();

                    const oListBinding = oModel.bindList("/ZSD_BIK_EXCEL_UP_DD", null, null, null, {
                        $$updateGroupId: sGroupId
                    });

                    aPayload.forEach((oRowData) => {
                        oListBinding.create(oRowData, true);
                    });

                    // Batch isteğini gönder
                    await oModel.submitBatch(sGroupId);
                    BusyIndicator.hide();

                    if (oModel.hasPendingChanges(sGroupId)) {
                        oListBinding.resetChanges();
                        MessageBox.error("Veriler kaydedilirken bir hata oluştu. Lütfen verilerinizi ve yetkilerinizi kontrol ediniz.");
                    } else {
                        MessageBox.success(`${aPayload.length} adet kayıt başarıyla sisteme aktarıldı.`, {
                            onClose: () => {
                                oFileUploader.clear();
                                this._oSelectedFile = null;
                            }
                        });
                    }
                } catch (err) {
                    BusyIndicator.hide();
                    MessageBox.error("Excel işlenirken beklenmeyen bir hata oluştu: " + (err.message || err));
                }
            };

            oReader.onerror = function () {
                BusyIndicator.hide();
                MessageBox.error("Dosya okunurken sistemsel bir hata oluştu.");
            };

            oReader.readAsArrayBuffer(oFile);
        }
    });
});