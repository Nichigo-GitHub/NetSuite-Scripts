/**
 * @NApiVersion 2.x
 * @NScriptType Restlet
 * @NModuleScope Public
 */

define(['N/log', 'N/search'], function (log, search) {
    function getDefaultValue(fromWarehouseLocation, toWarehouseLocation) {
        var defaultValue = '';
        // Set default value based on warehouse location
        if (toWarehouseLocation === 'KPVN HANOI : HANOI BRANCH - PRO-DIV1') {
            defaultValue = 'H-Branch Prod WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI BRANCH - PRO-DIV2') {
            defaultValue = 'H-Branch Prod WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI BRANCH - PRO-DIV3') {
            defaultValue = 'H-Branch Prod WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI BRANCH - QA') {
            defaultValue = 'H-Branch QA WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI BRANCH - FG WH') {
            defaultValue = 'H-Branch FG Staging';
        }

        else if (toWarehouseLocation === 'KPVN HANOI : HANOI EPE - PRO-DIV1') {
            defaultValue = 'H-EPE Prod WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI EPE - PRO-DIV2') {
            defaultValue = 'H-EPE Prod WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI EPE - PRO-DIV3') {
            defaultValue = 'H-EPE Prod WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI EPE - QA') {
            defaultValue = 'H-EPE QA WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI EPE - FG WH') {
            defaultValue = 'H-EPE FG Staging';
        }

        else if (toWarehouseLocation === 'KPVN HANOI : HANOI TRADING - QA') {
            defaultValue = 'H-Trading QA WIP';
        } else if (toWarehouseLocation === 'KPVN HANOI : HANOI TRADING - FG WH') {
            defaultValue = 'H-Trading FG Staging';
        }

        else if (toWarehouseLocation === 'KPVN AMATA : AMATA BRANCH - Main Location : AMATA BRANCH - Prod') {
            defaultValue = 'A-Branch Prod WIP';
        } else if (toWarehouseLocation === 'KPVN AMATA : AMATA BRANCH - Main Location : AMATA BRANCH - QA') {
            defaultValue = 'A-Branch QA WIP';
        } else if (toWarehouseLocation === 'KPVN AMATA : AMATA BRANCH - Main Location : AMATA BRANCH - FG WH') {
            defaultValue = 'A-Branch FG Staging';
        }

        else if (toWarehouseLocation === 'KPVN AMATA : AMATA EPE - Main Location : AMATA EPE - Prod') {
            defaultValue = 'A-EPE Prod WIP';
        } else if (toWarehouseLocation === 'KPVN AMATA : AMATA EPE - Main Location : AMATA EPE - QA') {
            defaultValue = 'A-EPE QA WIP';
        } else if (toWarehouseLocation === 'KPVN AMATA : AMATA EPE - Main Location : AMATA EPE - FG WH') {
            defaultValue = 'A-EPE FG Staging';
        }

        else if (toWarehouseLocation === 'KPVN AMATA : AMATA TRADING - Main Location : AMATA TRADING - QA') {
            defaultValue = 'A-Trading QA WIP';
        } else if (toWarehouseLocation === 'KPVN AMATA : AMATA TRADING - Main Location : AMATA TRADING - FG WH') {
            defaultValue = 'A-Trading FG Staging';
        }

        else if (toWarehouseLocation === 'KPPI Cebu Warehouse : Production- C') {
            defaultValue = 'Prod Staging';
        } else if (toWarehouseLocation === 'KPPI Cebu Warehouse : QA - C') {
            defaultValue = 'QA WIP';
        } else if (toWarehouseLocation === 'KPPI Cebu Warehouse : Finished Goods - C') {
            defaultValue = 'SOLD OUT FG';
        }

        else if (toWarehouseLocation === 'KPPI Laguna Warehouse : Production - M' && fromWarehouseLocation === 'KPPI Laguna Warehouse : Finished Goods - M') {
            defaultValue = 'PROD WIP';
        }

        return defaultValue;
    }

    function doGet(params) {
        // Log the value of params.toWarehouseLocationId
        log.error({
            title: 'to Warehouse Location Name',
            details: params.toWarehouseLocationId
        });

        log.error({
            title: 'from Warehouse Location Parameter',
            details: params.fromWarehouseLocationId
        });

        var fromWarehouseLocation = params.fromWarehouseLocationId;
        var toWarehouseLocation = params.toWarehouseLocationId;

        if (fromWarehouseLocation) {
            var fromLocationNameSearch = search.create({
                type: search.Type.LOCATION,
                filters: [
                    ['internalid', 'is', fromWarehouseLocation]
                ],
                columns: [
                    search.createColumn({ name: 'internalid' }),
                    search.createColumn({ name: 'name' })
                ]
            });

            var fromLocationNameResult = fromLocationNameSearch.run().getRange({
                start: 0,
                end: 1
            });

            fromWarehouseLocation = fromLocationNameResult[0].getValue({ name: 'name' });

            log.error({
                title: 'from Warehouse Location Name',
                details: fromWarehouseLocation
            });
        }

        // Call the function to get the default value
        var defaultValue = getDefaultValue(fromWarehouseLocation, toWarehouseLocation);

        // Log the value of Default Value
        log.error({
            title: 'Default Value',
            details: defaultValue
        });

        return defaultValue;
    }

    return {
        get: doGet
    };
});