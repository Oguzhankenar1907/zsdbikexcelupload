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

        // Sipariş Oluşturma Mantığı & OData / Backend Entegrasyonu
        _executeOrderCreation: async function (aItems) {
            BusyIndicator.show(0);

            try {
                // Backend RAP Action / OData çağrısı hazır olduğunda burası çalışacaktır.
                // Simülasyon gecikmesi:
                await new Promise((resolve) => setTimeout(resolve, 1000));

                BusyIndicator.hide();

                MessageBox.success(
                    aItems.length + " adet kayıt için SD Satış Siparişi başarıyla oluşturuldu.",
                    {
                        title: "İşlem Başarılı"
                    }
                );

            } catch (err) {
                BusyIndicator.hide();
                MessageBox.error("Sipariş oluşturulurken bir hata meydana geldi: " + (err.message || err));
            }
        }
    });
});
