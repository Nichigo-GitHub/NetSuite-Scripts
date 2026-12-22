/**
 *    Copyright 2016 NetSuite Inc. User may not copy, modify, distribute, or re-bundle or otherwise make available this code.
 */
/**
 * @NApiVersion 2.x
 * @NScriptType Restlet
 * @NModuleScope Public
 */
define(['N/runtime', 'N/search', './wms_utility', './wms_translator', 'N/runtime'],

	function (runtime, search, utility, translator, runtime) {

		/**
		 * Gets warehouse locations configured for logged in user.
		 *
		 * @param {Object} requestParams - Parameters from HTTP request URL;
		 * @returns {Object} object with array of applicable warehouse
		 * @since 2015.1
		 */
		function doPost(requestBody) {

			var requestParams = '';
			var debugString = '';
			var currentUser = runtime.getCurrentUser();
			var currentRole = Number(currentUser.role);
			var warehouseListDetails = {};
			try {
				if (utility.isValueValid(requestBody)) {
					requestParamsObj = requestBody.params;
					var inventoryFromWarehouseLocId = requestParamsObj.inventoryFromWarehouseLocId;
					var itemId = requestParamsObj.itemId;
					var processType = requestParamsObj.processType;

					if (inventoryFromWarehouseLocId.indexOf(':') !== -1) {
						var nameParts = inventoryFromWarehouseLocId.split(':');
						var name = nameParts[1].trim();
						log.debug('doPost - Warehouse Location Name', { name: name });
						var warehouseLocationSearch = search.create({
							type: 'location',
							filters: [
								['name', search.Operator.CONTAINS, name]
							],
							columns: ['internalid']
						});
						var warehouseLocationResults = warehouseLocationSearch.run().getRange({ start: 0, end: 1 });
						if (warehouseLocationResults.length > 0) {
							inventoryFromWarehouseLocId = warehouseLocationResults[0].getValue('internalid');
							log.debug('doPost - Warehouse Location ID', { inventoryFromWarehouseLocId: inventoryFromWarehouseLocId });
						}
					}

					warehouseListDetails['getLanguage'] = utility.getCurrentUserLanguage();
					warehouseListDetails['userAccountId'] = runtime.accountId;
					var vRolebasedLocation = [];
					vRolebasedLocation = utility.getRoleBasedLocation(processType);
					warehouseListDetails['vRolebasedLocation'] = vRolebasedLocation;
					if (vRolebasedLocation.length == 0)
						//oneoworld account case when no location is configured, show all location
						vRolebasedLocation = utility.getAllLocations();
					if (processType == 'inventoryTransfer' && utility.isValueValid(inventoryFromWarehouseLocId)) {
						var index = vRolebasedLocation.indexOf(inventoryFromWarehouseLocId);
						if (index > -1)
							vRolebasedLocation.splice(index, 1);
					}
					var roleBasedLocationArray = this.getLocationName(vRolebasedLocation, currentRole, itemId);
					debugString = debugString + "roleBasedLocationArray" + roleBasedLocationArray;
					warehouseListDetails['roleBasedLocationArray'] = roleBasedLocationArray;
					warehouseListDetails['isValid'] = true;

					if (roleBasedLocationArray.length == 0) {
						warehouseListDetails['errorMessage'] = translator.getTranslationString('PO_WAREHOUSELIST.NOT_CONFIGURED');
						warehouseListDetails['isValid'] = false;
					} else {
						try {
							var dataObj = {
								'bundleName': 'WMS',
								'executionContext': 'FeatureUsage',
								'language': runtime.getCurrentUser().getPreference('LANGUAGE')
							};
							utility.logDatatoELK(dataObj);
						} catch (e) {
							log.error({ title: 'errorMessage in elk datalog', details: e.message + ' Stack :' + e.stack });
						}
					}
				}
				else {
					warehouseListDetails['errorMessage'] = translator.getTranslationString('PO_WAREHOUSELIST.NOT_CONFIGURED');
					warehouseListDetails['isValid'] = false;
				}
			}
			catch (e) {
				warehouseListDetails['isValid'] = false;
				warehouseListDetails['errorMessage'] = e.message;
				log.error({ title: 'errorMessage', details: e.message + " Stack :" + e.stack });
				log.error({ title: 'debugString', details: debugString });
			}
			return warehouseListDetails;
		}

		function getLocationName(vRoleLocation, currentRole, itemId) {
			var locationArray = [];

			var itemCategorySearch = search.create({
				type: search.Type.ITEM,
				filters: [
					['internalid', 'anyof', itemId],
					'AND',
					['type', 'anyof', 'LotNumberedInventoryItem']
				],
				columns: [
					search.createColumn({ name: 'custitem62' }),
					search.createColumn({ name: 'type' })
				]
			});

			var itemCategoryResult = itemCategorySearch.run().getRange({
				start: 0,
				end: 1
			});

			log.debug('getLocationName - Item Category Result', { itemCategoryResult: itemCategoryResult });
			var itemCategory = itemCategoryResult.length > 0 ? itemCategoryResult[0]['custitem62'] : null;
			var itemType = itemCategoryResult.length > 0 ? itemCategoryResult[0]['type'] : null;

			log.debug('getLocationName - Item ID', { itemId: itemId });
			log.debug('getLocationName - Item Category', { itemCategory: itemCategory });
			log.debug('getLocationName - Item Type', { itemType: itemType });

			var filters = new Array();
			if (vRoleLocation.length > 0)
				filters.push(search.createFilter({
					name: 'internalid',
					operator: search.Operator.ANYOF,
					values: vRoleLocation
				}));
			var columns = new Array();
			columns.push(search.createColumn({
				name: 'name'
			}));
			columns.push(search.createColumn({
				name: 'usesbins'
			}));
			var locationNameSearch = search.create({
				type: 'location',
				filters: filters,
				columns: columns
			});

			var locationNames = utility.getSearchResultInJSON(locationNameSearch);

			for (i in locationNames) {
				var locationObj = {};
				if (currentRole === 1410) {
					 if (itemCategory === 8 || itemCategory === '8' || itemType === null || itemType === undefined) {
						if (locationNames[i]['id'] == 820 || locationNames[i]['id'] == 821 || locationNames[i]['id'] == 950) {
							locationObj['id'] = locationNames[i]['id'];
							locationObj['name'] = locationNames[i]['name'];
							locationObj['locUseBinsFlag'] = locationNames[i]['usesbins'];
							locationArray.push(locationObj);
						}
					} else if (!itemCategory === 8 || !itemCategory === '8' || itemCategory === null || itemCategory === undefined) {
						if (locationNames[i]['id'] == 820 || locationNames[i]['id'] == 950) {
							locationObj['id'] = locationNames[i]['id'];
							locationObj['name'] = locationNames[i]['name'];
							locationObj['locUseBinsFlag'] = locationNames[i]['usesbins'];
							locationArray.push(locationObj);
						}
					}
				} else if (currentRole === 1387) {
					if (locationNames[i]['id'] == 889 || locationNames[i]['id'] == 891 || locationNames[i]['id'] == 921) {
						locationObj['id'] = locationNames[i]['id'];
						locationObj['name'] = locationNames[i]['name'];
						locationObj['locUseBinsFlag'] = locationNames[i]['usesbins'];
						locationArray.push(locationObj);
					}
				}
			}
			return locationArray;
		}


		return {
			'post': doPost,
			getLocationName: getLocationName
		};

	});
