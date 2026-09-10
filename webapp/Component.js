sap.ui.define([
    "sap/ui/core/UIComponent",
    "com/demiroren/golive/zsdbikexcelupload/model/models"
], (UIComponent, models) => {
    "use strict";

    return UIComponent.extend("com.demiroren.golive.zsdbikexcelupload.Component", {
        metadata: {
            manifest: "json",
            interfaces: [
                "sap.ui.core.IAsyncContentCreation"
            ]
        },

        init() {
            // call the base component's init function
            UIComponent.prototype.init.apply(this, arguments);

            // set the device model
            this.setModel(models.createDeviceModel(), "device");

            // Global application model for sharing selected organizational units and preview state
            const oAppModel = new sap.ui.model.json.JSONModel({
                selectedOrg: {
                    bukrs: "",
                    bukrsText: "",
                    vkorg: "",
                    vkorgText: "",
                    vtweg: "",
                    spart: ""
                }
            });
            this.setModel(oAppModel, "appModel");

            // enable routing
            this.getRouter().initialize();
        }
    });
});