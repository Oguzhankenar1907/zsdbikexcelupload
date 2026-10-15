sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/core/routing/History",
    "sap/ui/export/Spreadsheet",
    "sap/ui/model/json/JSONModel",
    "sap/m/MessageToast",
    "sap/m/MessageBox",
    "sap/ui/core/BusyIndicator",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "com/demiroren/golive/zsdbikexcelupload/libs/xlsx.full.min"
], function (Controller, History, Spreadsheet, JSONModel, MessageToast, MessageBox, BusyIndicator, Filter, FilterOperator) {
    "use strict";

    return Controller.extend("com.demiroren.golive.zsdbikexcelupload.controller.Upload", {

        onInit: function () {
            this._oSelectedFile = null;
            this._aParsedPayload = [];

            // Canlı önizleme modeli
            const oPreviewModel = new JSONModel({
                items: [],
                count: 0,
                totalMatrah: "0,00",
                totalTutar: "0,00",
                fileName: ""
            });
            this.getView().setModel(oPreviewModel, "previewModel");

            // Ekrana her gelindiğinde temiz sayfa açılmasını sağlama
            const oRouter = this.getOwnerComponent().getRouter();
            oRouter.getRoute("RouteUpload").attachPatternMatched(this._onRouteMatched, this);
        },

        _onRouteMatched: function () {
            this.onClearPreview();
        },

        onNavBack: function () {
            this.onClearPreview();
            const oHistory = History.getInstance();
            const sPreviousHash = oHistory.getPreviousHash();

            if (sPreviousHash !== undefined) {
                window.history.go(-1);
            } else {
                const oRouter = this.getOwnerComponent().getRouter();
                oRouter.navTo("RouteMain", {}, true);
            }
        },

        // Dosya türü uyuşmazlığı kontrolü



        onFileTypeMismatch: function (oEvent) {
            const sSupportedTypes = oEvent.getParameter("fileType") || "xlsx, xls";
            MessageBox.error("Desteklenmeyen dosya türü seçildi. Lütfen sadece (" + sSupportedTypes + ") uzantılı Excel dosyalarını seçiniz.");
        },

        // Dosya seçildiğinde anında önizleme tablosuna aktar
        onFileChange: function (oEvent) {
            const aFiles = oEvent.getParameter("files");
            if (aFiles && aFiles.length > 0) {
                const oFile = aFiles[0];

                // Şirket Kodu ile Dosya Adı uyumluluk kontrolü
                if (!this._validateFileNameForCompany(oFile.name)) {
                    this.onClearPreview();
                    MessageBox.error("Bu şirkette yanlış dosyayı seçtiniz");
                    return;
                }

                this._oSelectedFile = oFile;
                this._parseAndPreviewExcel(this._oSelectedFile);
            } else {
                this._oSelectedFile = null;
                this.onClearPreview();
            }
        },

        // Dosya adı ile seçilen şirket kodunu küçük harf ve Türkçe karakter normalizasyonu ile kontrol etme
        _validateFileNameForCompany: function (sFileName) {
            if (!sFileName) {
                return false;
            }

            const oAppModel = this.getOwnerComponent().getModel("appModel");
            const oSelectedOrg = (oAppModel && oAppModel.getProperty("/selectedOrg")) || {};
            const sBukrs = (oSelectedOrg.bukrs || "").trim();

            // Eğer şirket seçilmemişse doğrulamayı geç
            if (!sBukrs) {
                return true;
            }

            // Türkçe karakterleri ve büyük-küçük harfleri normalize eden fonksiyon
            const normalize = function (text) {
                if (!text) {
                    return "";
                }
                return text
                    .toString()
                    .replace(/İ/g, "i")
                    .replace(/I/g, "ı")
                    .toLowerCase()
                    .replace(/ı/g, "i")
                    .replace(/ç/g, "c")
                    .replace(/ğ/g, "g")
                    .replace(/ö/g, "o")
                    .replace(/ş/g, "s")
                    .replace(/ü/g, "u");
            };

            const sNormalizedFileName = normalize(sFileName);

            // Şirket kodlarına karşılık gelen anahtar kelimeler
            const mCompanyKeywords = {
                "2000": ["hurriyet"],
                "1800": ["demiroren"],
                "2300": ["milliyet"],
                "2600": ["vatan"],
                "2200": ["mes", "cnn"]
            };

            const aExpectedKeywords = mCompanyKeywords[sBukrs];
            if (!aExpectedKeywords) {
                return true;
            }

            // Seçilen şirketin anahtar kelimesi dosya adında geçiyor mu?
            const bMatchesSelectedCompany = aExpectedKeywords.some(function (keyword) {
                return sNormalizedFileName.indexOf(normalize(keyword)) !== -1;
            });

            return bMatchesSelectedCompany;
        },

        // Excel dosyasını oku ve canlı önizleme modeline yükle
        _parseAndPreviewExcel: function (oFile) {
            const oXLSX = window.XLSX;
            if (!oXLSX) {
                MessageBox.error("Excel okuma kütüphanesi yüklenemedi. Sayfayı yenileyip tekrar deneyiniz.");
                return;
            }

            BusyIndicator.show(0);
            const oReader = new FileReader();

            oReader.onload = (e) => {
                try {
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

                    const isValidNumericValue = (val) => {
                        if (val === null || val === undefined) return false;
                        if (typeof val === "number") return !isNaN(val) && isFinite(val);
                        let sVal = String(val).trim();
                        if (!sVal) return false;

                        // Pozitif veya negatif işareti ayıkla
                        if (sVal.startsWith("+") || sVal.startsWith("-")) {
                            sVal = sVal.substring(1).trim();
                        }
                        if (!sVal) return false;

                        // Binlik ve ondalık ayraçlarını standartlaştırma
                        if (sVal.indexOf(".") !== -1 && sVal.indexOf(",") !== -1) {
                            if (sVal.lastIndexOf(".") < sVal.lastIndexOf(",")) {
                                // TR formatı: örn. 123.413,51
                                sVal = sVal.replace(/\./g, "").replace(",", ".");
                            } else {
                                // EN formatı: örn. 123,413.51
                                sVal = sVal.replace(/,/g, "");
                            }
                        } else if (sVal.indexOf(",") !== -1) {
                            // Sadece virgül var: örn. 68,00
                            sVal = sVal.replace(",", ".");
                        }

                        // Geriye sadece rakamlar ve en fazla bir ondalık nokta kalmalıdır
                        return /^\d+(\.\d+)?$/.test(sVal);
                    };

                    const isValidMatlupTipi = (sVal) => {
                        if (!sVal) return false;
                        const sNormalized = sVal.toString().trim()
                            .replace(/İ/g, "i")
                            .replace(/I/g, "ı")
                            .toLowerCase()
                            .replace(/ı/g, "i")
                            .replace(/ç/g, "c")
                            .replace(/ğ/g, "g")
                            .replace(/ö/g, "o")
                            .replace(/ş/g, "s")
                            .replace(/ü/g, "u");

                        return sNormalized === "ihale" || sNormalized === "resmi" || sNormalized === "aracilik";
                    };

                    const formatMatlupTipi = (sVal) => {
                        if (!sVal) return "";
                        const sNormalized = sVal.toString().trim()
                            .replace(/İ/g, "i")
                            .replace(/I/g, "ı")
                            .toLowerCase()
                            .replace(/ı/g, "i")
                            .replace(/ç/g, "c")
                            .replace(/ğ/g, "g")
                            .replace(/ö/g, "o")
                            .replace(/ş/g, "s")
                            .replace(/ü/g, "u");

                        if (sNormalized === "ihale") return "İhale";
                        if (sNormalized === "resmi") return "Resmi";
                        if (sNormalized === "aracilik") return "Aracılık";
                        return sVal.trim();
                    };

                    const parseNumericValue = (val) => {
                        if (val === null || val === undefined || val === "") return 0;
                        if (typeof val === "number") return isNaN(val) ? 0 : val;
                        let sVal = String(val).trim();
                        if (!sVal) return 0;
                        if (sVal.indexOf(".") !== -1 && sVal.indexOf(",") !== -1) {
                            if (sVal.lastIndexOf(".") < sVal.lastIndexOf(",")) {
                                sVal = sVal.replace(/\./g, "").replace(",", ".");
                            } else {
                                sVal = sVal.replace(/,/g, "");
                            }
                        } else if (sVal.indexOf(",") !== -1) {
                            sVal = sVal.replace(",", ".");
                        }
                        const num = parseFloat(sVal);
                        return isNaN(num) ? 0 : num;
                    };

                    let fTotalMatrah = 0;
                    let fTotalTutar = 0;

                    // Excel sütunlarını eşle
                    const aPayload = aRawData.map((row, index) => {
                        const sMatrah = String(row["Satıcı Fatura Matrah"] || row.SaticiFaturaMatrah || row.SATICIFATURAMATRAH || row.ZBFM || "").trim();
                        const sTutar = String(row.Tutar || row.TUTAR || "").trim();

                        const fMatrah = parseNumericValue(sMatrah);
                        const fTutar = parseNumericValue(sTutar);

                        fTotalMatrah += fMatrah;
                        fTotalTutar += fTutar;

                        const sRawMatlupTipi = String(row["Matlup Tipi"] || row.MatlupTipi || row.MATLUP_TIPI || row["MATLUP TIPI"] || row["MATLUP TİPİ"] || "").trim();

                        return {
                            Index: index + 1,
                            MATLUP_TIPI: formatMatlupTipi(sRawMatlupTipi) || sRawMatlupTipi,
                            MATLUP_NO: String(row["Matlup No"] || row.MatlupNo || row.MATLUP_NO || row["MATLUP NO"] || "").trim(),
                            MATLUP_TARIHI: String(row["Matlup Tarihi"] || row.MatlupTarihi || row.MATLUP_TARIHI || row["MATLUP TARIHI"] || row["MATLUP TARİHİ"] || "").trim(),
                            IHREZ: String(row["İlan No"] || row["Ilan No"] || row.IlanNo || row.ILAN_NO || row.IHREZ || row["ILAN NO"] || row["İLAN NO"] || "").trim(),
                            KDMAT: String(row["İlan Veren Müşteri"] || row["Ilan Veren Musteri"] || row.IlanVerenMusteri || row.MUSTERI_NO || row.KDMAT || row["İLAN VEREN MÜŞTERİ"] || row["ILAN VEREN MUSTERI"] || "").trim().substring(0, 35),
                            IPTAL: String(row["İptal?"] || row["Iptal?"] || row["İptal"] || row.Iptal || row.IPTAL || row["İPTAL?"] || row["IPTAL?"] || row["İPTAL"] || "").trim(),
                            KWMENG: String(row.Ebat || row.EBAT || row.KWMENG || row["EBAT"] || "").trim(),
                            ZB00: String(row["Birim Fiyat"] || row.BirimFiyat || row.BIRIM_FIYAT || row.ZB00 || row["BIRIM FIYAT"] || row["BİRİM FİYAT"] || "").trim(),
                            WAERK: String(row["Pb."] || row.Pb || row["Para Birimi"] || row.PARA_BIRIMI || row.WAERK || row["PB."] || row["PB"] || "").trim(),
                            YAYINTARIHI: String(row["Yayın Tarihi"] || row["Yayin Tarihi"] || row.YayinTarihi || row.YAYINTARIHI || row["YAYIN TARIHI"] || row["YAYIN TARİHİ"] || "").trim(),
                            ZBIL: String(row["İlan Bedeli"] || row["Ilan Bedeli"] || row.IlanBedeli || row.ILAN_BEDELI || row.ZBIL || "").trim(),
                            ZBKO: String(row["Komisyon Oranı"] || row["Komisyon Orani"] || row.KomisyonOrani || row.KOMISYON_ORANI || row.ZBKO || "").trim(),
                            ZBKT: String(row["Komisyon Bedeli"] || row.KomisyonBedeli || row.KOMISYON_BEDELI || row.ZBKT || "").trim(),
                            ZBFM: sMatrah,
                            KDV: String(row.KDV || row.Kdv || "").trim(),
                            TEVKIFAT: String(row.Tevkifat || row.TEVKIFAT || "").trim(),
                            TUTAR: sTutar,
                            SATICIFATURATUTARI: String(row["Satıcı Fatura Tutarı"] || row["Satici Fatura Tutari"] || row.SaticiFaturaTutari || row.SATICIFATURATUTARI || "").trim()
                        };
                    }).filter((item) => {
                        return Object.entries(item).some(([k, v]) => k !== "Index" && v !== "");
                    });

                    if (aPayload.length === 0) {
                        BusyIndicator.hide();
                        MessageBox.warning("Excel dosyasında geçerli veri satırı bulunamadı.");
                        return;
                    }

                    // Zorunlu alanların kontrolü
                    const aRequiredFields = [
                        { key: "MATLUP_TIPI", label: "Matlup Tipi" },
                        { key: "MATLUP_NO", label: "Matlup No" },
                        { key: "MATLUP_TARIHI", label: "Matlup Tarihi" },
                        { key: "IHREZ", label: "İlan No" },
                        { key: "KDMAT", label: "İlan Veren Müşteri" },
                        { key: "IPTAL", label: "İptal?" },
                        { key: "KWMENG", label: "Ebat" },
                        { key: "ZB00", label: "Birim Fiyat" },
                        { key: "WAERK", label: "Pb." },
                        { key: "YAYINTARIHI", label: "Yayın Tarihi" }
                    ];

                    const aValidationErrors = [];
                    aPayload.forEach((item) => {
                        const aMissingFields = [];
                        aRequiredFields.forEach((field) => {
                            const val = item[field.key];
                            if (val === undefined || val === null || String(val).trim() === "") {
                                aMissingFields.push(field.label);
                            }
                        });

                        const aRowErrors = [];
                        if (aMissingFields.length > 0) {
                            aRowErrors.push("Boş alan(lar): [" + aMissingFields.join(", ") + "]");
                        }

                        // Matlup Tipi geçerlilik kontrolü (Sadece 'İhale', 'Resmi', 'Aracılık' olabilir)
                        if (item.MATLUP_TIPI && !isValidMatlupTipi(item.MATLUP_TIPI)) {
                            aRowErrors.push("Matlup Tipi sadece 'İhale', 'Resmi' veya 'Aracılık' olabilir (Girilen değer: '" + item.MATLUP_TIPI + "')");
                        }

                        // Ebat alanının sayısal (nümerik) kontrolü
                        if (item.KWMENG && !isValidNumericValue(item.KWMENG)) {
                            aRowErrors.push("Ebat alanı sadece sayı (nümerik) olabilir (Girilen değer: '" + item.KWMENG + "')");
                        }

                        if (aRowErrors.length > 0) {
                            // Başlık satırı 1. satır olduğu için Excel satır numarası Index + 1'dir
                            const iExcelRow = item.Index + 1;
                            aValidationErrors.push("• Satır " + iExcelRow + ": " + aRowErrors.join(" | "));
                        }
                    });

                    if (aValidationErrors.length > 0) {
                        BusyIndicator.hide();
                        this.onClearPreview();

                        let sErrorMsg = "Excel dosyasında aşağıdaki hatalar tespit edildi:\n\n";
                        if (aValidationErrors.length <= 10) {
                            sErrorMsg += aValidationErrors.join("\n");
                        } else {
                            sErrorMsg += aValidationErrors.slice(0, 10).join("\n") + "\n\n... ve " + (aValidationErrors.length - 10) + " satırda daha hata bulunmaktadır.";
                        }
                        sErrorMsg += "\n\nLütfen Excel dosyasındaki hataları düzeltip tekrar deneyiniz.";

                        MessageBox.error(sErrorMsg, {
                            title: "Excel Doğrulama Hatası"
                        });
                        return;
                    }

                    this._aParsedPayload = aPayload;

                    // Sayı formatlayıcı
                    const formatCur = (num) => {
                        return num.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    };

                    const oPreviewModel = this.getView().getModel("previewModel");
                    oPreviewModel.setProperty("/items", aPayload);
                    oPreviewModel.setProperty("/count", aPayload.length);
                    oPreviewModel.setProperty("/totalMatrah", formatCur(fTotalMatrah));
                    oPreviewModel.setProperty("/totalTutar", formatCur(fTotalTutar));
                    oPreviewModel.setProperty("/fileName", oFile.name);

                    BusyIndicator.hide();
                    MessageToast.show(aPayload.length + " adet satır başarıyla okundu ve listelendi.");

                } catch (err) {
                    BusyIndicator.hide();
                    MessageBox.error("Excel işlenirken hata oluştu: " + (err.message || err));
                }
            };

            oReader.onerror = () => {
                BusyIndicator.hide();
                MessageBox.error("Dosya okunurken bir hata oluştu.");
            };

            oReader.readAsArrayBuffer(oFile);
        },

        // Önizleme tablosunda anlık arama
        onSearchPreview: function (oEvent) {
            const sQuery = oEvent.getParameter("newValue") || "";
            const oTable = this.byId("previewTable");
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

        // Önizlemeyi temizleme
        onClearPreview: function () {
            this._oSelectedFile = null;
            this._aParsedPayload = [];

            const oUploader = this.byId("fileUploader");
            if (oUploader) {
                oUploader.clear();
            }

            const oSearchField = this.byId("searchField");
            if (oSearchField) {
                oSearchField.setValue("");
            }

            const oPreviewModel = this.getView().getModel("previewModel");
            if (oPreviewModel) {
                oPreviewModel.setProperty("/items", []);
                oPreviewModel.setProperty("/count", 0);
                oPreviewModel.setProperty("/totalMatrah", "0,00");
                oPreviewModel.setProperty("/totalTutar", "0,00");
                oPreviewModel.setProperty("/fileName", "");
            }

            const oTable = this.byId("previewTable");
            if (oTable && oTable.getBinding("items")) {
                oTable.getBinding("items").filter([]);
            }
        },

        /**
         * Standart Excel şablonunu oluşturur ve indirir.
         */
        onDownloadTemplatePress: function () {
            const aColumns = this._getTemplateColumns();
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
            } catch (ex) {
                MessageBox.error("Excel şablonu oluşturulamadı: " + ex.message);
            }
        },

        /**
         * Excel şablonu sütun başlıkları ve tipleri
         */
        _getTemplateColumns: function () {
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
         * Seçilen Excel dosyasını onay sonrası CDS / OData V4 servisine yükler.
         */
        onUploadPress: function () {
            if (!this._aParsedPayload || this._aParsedPayload.length === 0) {
                MessageBox.warning("Lütfen öncelikle yüklenecek geçerli bir Excel dosyası seçiniz.");
                return;
            }

            const iCount = this._aParsedPayload.length;

            MessageBox.confirm(
                "Önizlemedeki " + iCount + " adet kayıt SAP sistemine aktarılacaktır.\n\nDevam etmek istiyor musunuz?",
                {
                    title: "Kayıt Onayı",
                    actions: [MessageBox.Action.YES, MessageBox.Action.NO],
                    emphasizedAction: MessageBox.Action.YES,
                    onClose: (sAction) => {
                        if (sAction === MessageBox.Action.YES) {
                            this._executeBatchUpload();
                        }
                    }
                }
            );
        },

        // Gerçek OData Batch Kayıt işlemi
        _executeBatchUpload: async function () {
            try {
                BusyIndicator.show(0);
                const aPayload = this._aParsedPayload;

                const oModel = this.getView().getModel();
                const sGroupId = "excelUploadGroup_" + Date.now();

                const oListBinding = oModel.bindList("/ZR_SDT_EXCEL_UPLOAD", null, null, null, {
                    $$updateGroupId: sGroupId
                });

                // YENİ EKLENEN KISIM: Oluşturulan bağlamları (context) tutacağımız dizi
                const aCreatedContexts = [];

                aPayload.forEach((oRowData) => {
                    const oRecord = Object.assign({}, oRowData);
                    delete oRecord.Index;
                    // create metodu bize bir context döner, bunu diziye ekliyoruz
                    const oContext = oListBinding.create(oRecord, true);
                    aCreatedContexts.push(oContext);
                });

                // Batch isteğini gönder
                await oModel.submitBatch(sGroupId);
                BusyIndicator.hide();

                if (oModel.hasPendingChanges(sGroupId)) {
                    oListBinding.resetChanges();
                    MessageBox.error("Veriler kaydedilirken bir hata oluştu. Lütfen verilerinizi ve yetkilerinizi kontrol ediniz.");
                } else {

                    // YENİ EKLENEN KISIM: SAP'nin arka planda ürettiği UNIQUE_ID ve ITEM_ID'leri alıp payload'a ekliyoruz
                    aCreatedContexts.forEach((oContext, index) => {
                        aPayload[index].UNIQUE_ID = oContext.getProperty("UNIQUE_ID");
                        aPayload[index].ITEM_ID = oContext.getProperty("ITEM_ID");
                    });

                    // Global appModel'e artık ID'leri dolmuş satırları aktarıyoruz
                    const oAppModel = this.getOwnerComponent().getModel("appModel");
                    if (oAppModel) {
                        oAppModel.setProperty("/orderPayload", aPayload);
                    }

                    MessageToast.show(aPayload.length + " adet kayıt sisteme aktarıldı, Sipariş ekranına yönlendiriliyorsunuz...");

                    // Adım 3: Sipariş Oluşturma sayfasına yönlendir
                    const oRouter = this.getOwnerComponent().getRouter();
                    oRouter.navTo("RouteOrder");
                }
            } catch (err) {
                BusyIndicator.hide();
                MessageBox.error("Excel verileri yüklenirken beklenmeyen bir hata oluştu: " + (err.message || err));
            }
        }
    });
});