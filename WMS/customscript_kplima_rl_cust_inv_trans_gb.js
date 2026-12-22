/**
 * @NApiVersion 2.x
 * @NScriptType Restlet
 * @NModuleScope public
 */
define(['N/search', 'N/record', './wms_utility', './big', './wms_translator', './wms_inventory_utility_lima'],
	/**
	 * @param {search} search
	 */
	function (search, record, utility, Big, translator, invtUtility) {

		/**
		 * Function to validate the entered to Bin location.
		 *
		 * @param {Object} requestParams - Parameters from HTTP request URL; parameters will be passed into function as an Object (for all supported content types)
		 * @returns {string | Object} HTTP response body; return string when request Content-Type is 'text/plain'; return Object when request Content-Type is 'application/json'
		 */
		function doPost(requestBody) {

			var scannedQuantity = '';
			var fromBinName = '';
			var binName = '';
			var preferedBinName = '';
			var blnMixItem = '';
			var blnMixLot = '';
			var itemType = '';
			var fromBinInternalId = '';
			var itemInternalId = '';
			var warehouseLocationId = '';
			var lotName = '';
			var actualBeginTime = '';
			var stockConversionRate = '';
			var stockUnitName = '';
			var serialString = '';
			var unitType = '';
			var putawayAll = '';
			var binValidateArray = {};
			var debugString = '';
			var processType = '';
			var lotInternalId = '';
			var lotId = '';
			var toWarehouseLocationId = '';
			var isValidBin = true;
			var requestParams = '';
			var fromBinLocationType = null;
			var impactRec = {};
			var binTransferArr = [];
			var openTaskArr = [];
			var invTransferArr = [];
			var labelRecArr = [];
			var extlabelRecArr = [];
			var fromLocUseBinsFlag = '';
			var impactedRecords = {};
			var tallyLoopObj = '';
			var uomSelectionforFirstItr = '';
			var qtyUomSelected = '';
			var tallyScanBarCodeQty = '';
			var isTallyScanRequired = '';
			var barcodeQuantity = '';
			var toBinInternalId = '';
			var toBinInternalLoctype = '';
			var department = '',
				customer = '',
				preparedBy = '',
				issuedBy = '',
				inspectedBy = '',
				DRnumber = '',
				memo = '';
			var deliveryDate = '';
			var invTranID = '';
			var RMissuance = '';
			var wipitemName = '';
			var lineNo = '';

			try {
				if (utility.isValueValid(requestBody)) {
					requestParams = requestBody.params;
					invTranID = requestParams.lotName;
					department = requestParams.department.label;
					customer = requestParams.customer;
					preparedBy = requestParams.preparedBy;
					issuedBy = requestParams.issuedBy;
					inspectedBy = requestParams.inspectedBy;
					DRnumber = requestParams.DRnumber;
					memo = requestParams.memo;
					deliveryDate = requestParams.deliveryDate;
					scannedQuantity = requestParams.scannedQuantity;
					fromBinName = requestParams.fromBinName;
					binName = requestParams.binName;
					preferedBinName = requestParams.preferedBinName;
					blnMixItem = requestParams.blnMixItem;
					blnMixLot = requestParams.blnMixLot;
					if (!blnMixItem)
						blnMixItem = true;
					if (!blnMixLot)
						blnMixLot = true;
					fromBinInternalId = requestParams.fromBinInternalId;
					itemInternalId = requestParams.itemInternalId;
					itemType = requestParams.itemType;
					warehouseLocationId = requestParams.warehouseLocationId;
					lotName = requestParams.lotName;
					lotInternalId = requestParams.lotInternalId;
					lotId = requestParams.lotId;
					actualBeginTime = requestParams.actualBeginTime;
					stockConversionRate = requestParams.stockConversionRate;
					stockUnitName = requestParams.stockUnitName;
					unitType = requestParams.unitType;
					putawayAll = requestParams.putawayAll;
					processType = requestParams.processType;
					toWarehouseLocationId = requestParams.toWarehouseLocationId;
					fromLocUseBinsFlag = requestParams.fromLocUseBinsFlag;
					serialString = requestParams["serialString[]"];
					tallyLoopObj = requestParams.tallyLoopObj;
					uomSelectionforFirstItr = requestParams.uomSelectionforFirstItr;
					qtyUomSelected = requestParams.qtyUomSelection;
					barcodeQuantity = requestParams.barcodeQuantity;
					isTallyScanRequired = requestParams.isTallyScanRequired;
					tallyScanBarCodeQty = requestParams.tallyScanBarCodeQty;
					RMissuance = requestParams.RMissuance;
					wipitemName = requestParams.wipitemName;
					lineNo = requestParams.transactionLineNo;

					/* log.debug({
						title: 'invTranID: ' + invTranID,
						details: 'JOnum: ' + requestParams.JOnum
					}); */

					if (invTranID != requestParams.JOnum) {
						if (!invTranID && requestParams.JOnum || itemType === "lotnumberedassemblyitem" && requestParams.JOnum) {
							invTranID = requestParams.JOnum;
						}
					}

					if (RMissuance == 'T') {
						if (warehouseLocationId.indexOf(':') !== -1) {
							var nameParts = warehouseLocationId.split(':');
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
								warehouseLocationId = warehouseLocationResults[0].getValue('internalid');
								log.debug('doPost - Warehouse Location ID', { warehouseLocationId: warehouseLocationId });
							}
						}
					}

					log.debug({
						title: 'requestParams',
						details: requestParams
					});
					var objInvDetails = [];
					if (!utility.isValueValid(binName)) {
						log.debug('error 108', 'error');
						binValidateArray.errorMessage = translator.getTranslationString('BINTRANSFER_ITEMORBINVALIDATE.EMPTY_INPUT');
						binValidateArray.isValid = false;
						isValidBin = false;
					} else if (fromBinName == binName && processType != 'inventoryTransfer') {
						log.debug('error 114', 'error');
						binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_TOBINVALIDATE.SAME_FROMANDTOBINS');
						binValidateArray.isValid = false;
						isValidBin = false;
					} else {
						tallyScanBarCodeQty = utility.isValueValid(tallyScanBarCodeQty) ? tallyScanBarCodeQty : 0;
						tallyLoopObj = utility.isValueValid(tallyLoopObj) ? tallyLoopObj : {};
						if (!utility.isValueValid(stockConversionRate)) {
							stockConversionRate = 1;
						}

						if (!utility.isValueValid(binName) &&
							(utility.isValueValid(preferedBinName) &&
								(utility.isValueValid(fromBinName) && preferedBinName != fromBinName))) {
							binName = preferedBinName;
						}
						binValidateArray.toBinName = binName;
						var binSearchResults = search.load({
							id: 'customsearch_bin_codes_whole_kppi'
						});
						var binSearchFilters = binSearchResults.filters;

						if (utility.isValueValid(binName)) {
							binSearchFilters.push(search.createFilter({
								name: 'custrecord_bin_code',
								operator: search.Operator.IS,
								values: binName
							}));
						}
						binSearchFilters.push(search.createFilter({
							name: 'inactive',
							operator: search.Operator.IS,
							values: false
						}));

						if (processType == 'inventoryTransfer') {
							if (utility.isValueValid(toWarehouseLocationId)) {
								binSearchFilters.push(search.createFilter({
									name: 'location',
									operator: search.Operator.ANYOF,
									values: toWarehouseLocationId
								}));
							}

						} else {
							if (utility.isValueValid(warehouseLocationId)) {
								binSearchFilters.push(search.createFilter({
									name: 'location',
									operator: search.Operator.ANYOF,
									values: warehouseLocationId
								}));
							}
						}
						log.debug({
							title: 'processType',
							details: processType
						});
						if (processType == 'BinTransfer') {
							var stgDirection = '';
							var binLookUp = search.lookupFields({
								type: search.Type.BIN,
								id: fromBinInternalId,
								columns: ['custrecord_wmsse_bin_loc_type', 'custrecord_wmsse_bin_stg_direction']
							});
							if (utility.isValueValid(binLookUp.custrecord_wmsse_bin_loc_type)) {
								fromBinLocationType = binLookUp.custrecord_wmsse_bin_loc_type;
							}
							if (binLookUp.custrecord_wmsse_bin_stg_direction != undefined && binLookUp.custrecord_wmsse_bin_stg_direction[0] != undefined) {
								stgDirection = binLookUp.custrecord_wmsse_bin_stg_direction[0].text;
							}
							var stgTypeArr = [];
							var stageLocArr = [];
							var BinlocationSearch = search.create({
								type: 'customlist_wmsse_bin_loc_type',
								columns: [{
									name: 'name'
								}]
							});
							var BinlocationTypes = BinlocationSearch.run().getRange({
								start: 0,
								end: 1000
							});
							if (BinlocationTypes != null && BinlocationTypes != '' && BinlocationTypes.length > 0) {
								stgTypeArr.push('Stage');
								if (processType == "BinTransfer" && utility.isValueValid(fromBinLocationType) && fromBinLocationType.length > 0 && fromBinLocationType[0].text == 'WIP') {
									stgTypeArr.push('WIP');
								}
								stageLocArr = utility.getStageLocations(stgTypeArr, BinlocationTypes);
							}
							if (stageLocArr.length > 0) {
								stageLocArr.push('@NONE@');
								binSearchFilters.push(search.createFilter({
									name: 'custrecord_wmsse_bin_loc_type',
									operator: search.Operator.ANYOF,
									values: stageLocArr
								}));
								log.debug({
									title: 'stgDirection',
									details: stgDirection
								});
								if (stgDirection != null && stgDirection != '' && stgDirection != 'null' &&
									stgDirection != undefined && stgDirection == 'Out') {
									binSearchFilters.push(search.createFilter({
										name: 'custrecord_wmsse_bin_stg_direction',
										operator: search.Operator.ANYOF,
										values: ['2']
									}));
								} else {
									binSearchFilters.push(search.createFilter({
										name: 'custrecord_wmsse_bin_stg_direction',
										operator: search.Operator.ANYOF,
										values: ['@NONE@', '1']
									}));
								}
							} else {
								binSearchFilters.push(search.createFilter({
									name: 'custrecord_wmsse_bin_loc_type',
									operator: search.Operator.ANYOF,
									values: ['@NONE@']
								}));
								binSearchFilters.push(search.createFilter({
									name: 'custrecord_wmsse_bin_stg_direction',
									operator: search.Operator.ANYOF,
									values: ['@NONE@']
								}));
							}

						} else {
							binSearchFilters.push(search.createFilter({
								name: 'custrecord_wmsse_bin_loc_type',
								operator: search.Operator.ANYOF,
								values: ['@NONE@']
							}));
							binSearchFilters.push(search.createFilter({
								name: 'custrecord_wmsse_bin_stg_direction',
								operator: search.Operator.ANYOF,
								values: ['@NONE@']
							}));

						}
						binSearchResults.filters = binSearchFilters;
						var binSearchResultsvalues = binSearchResults.run().getRange({
							start: 0,
							end: 1000
						});
						if (utility.isValueValid(binSearchResultsvalues)) {
							toBinInternalId = binSearchResultsvalues[0].id;
							toBinInternalLoctype = binSearchResultsvalues[0].getText('custrecord_wmsse_bin_loc_type');
						}

						log.debug({
							title: 'toBinInternalLoctype ' + toBinInternalId,
							details: toBinInternalLoctype
						});

						if (!utility.isValueValid(toBinInternalId) || (processType == 'BinTransfer' && toBinInternalLoctype == 'Stage' && fromBinLocationType != null && fromBinLocationType.length == 0)) {
							log.debug('error 266', 'error');
							binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_TOBINVALIDATE.INVALID_BIN');
							binValidateArray.isValid = false;
							isValidBin = false;
							log.debug({
								title: 'isValidBin',
								details: isValidBin
							});
						} else {

							var objInvDetails = [];
							var binLocArr = [];
							if (binName != preferedBinName) {
								if (blnMixItem == false || blnMixItem == "false") {
									log.debug({
										title: 'processType',
										details: processType
									});

									if (processType == 'inventoryTransfer') {
										objInvDetails = utility.fnGetInventoryBins(toWarehouseLocationId, itemInternalId, toBinInternalId);
									} else if ((processType == 'BinTransfer' && toBinInternalLoctype != 'Stage') || processType != 'BinTransfer') {
										objInvDetails = utility.fnGetInventoryBins(warehouseLocationId, itemInternalId, toBinInternalId);
									}

									if (objInvDetails.length > 0) {
										log.debug('error 288', 'error');
										binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_QUANTITYVALIDATE.MIXITEMS_FALSE');
										binValidateArray.isValid = false;
										isValidBin = false;
									}
								} else {
									if (processType == 'inventoryTransfer') {
										objInvDetails = utility.getItemMixFlagDetails(toWarehouseLocationId, itemInternalId, toBinInternalId, true, null);
									} else if ((processType == 'BinTransfer' && toBinInternalLoctype != 'Stage') || processType != 'BinTransfer') {
										objInvDetails = utility.getItemMixFlagDetails(warehouseLocationId, itemInternalId, toBinInternalId, true, null);
									}
									if (objInvDetails.length > 0) {
										log.debug('objInvDetails', objInvDetails);
										log.debug('error 301', 'error');
										binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_QUANTITYVALIDATE.BIN_MIXITEMS_FALSE');
										binValidateArray.isValid = false;
										isValidBin = false;
									}
								}

								if ((isValidBin != false) && ((blnMixLot == false || blnMixLot == "false")) && (itemType == "lotnumberedinventoryitem" || itemType == "lotnumberedassemblyitem")) {
									// Log itemType when evaluating lot-numbered item checks
									log.debug({
										title: 'itemType - lotnumber check',
										details: itemType
									});

									if (processType == 'inventoryTransfer') {
										binLocArr = utility.fnGetInventoryBinsForLot(toWarehouseLocationId, lotName, itemInternalId, toBinInternalId);
									} else if ((processType == 'BinTransfer' && toBinInternalLoctype != 'Stage') || processType != 'BinTransfer') {
										binLocArr = utility.fnGetInventoryBinsForLot(warehouseLocationId, lotName, itemInternalId, toBinInternalId);
									}

									if (binLocArr.length > 0) {
										for (var bin = 0; bin < binLocArr.length; bin++) {
											objInvDetails.push(binLocArr[bin]);
										}
									}
									if (objInvDetails.length > 0) {
										log.debug('error 323', 'error');
										binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_QUANTITYVALIDATE.MIXLOTS_FALSE');
										binValidateArray.isValid = false;
										isValidBin = false;
									}
								}
								if (isValidBin && ((objInvDetails.length == 0 && (blnMixItem == false || blnMixItem == "false")) ||
									(blnMixItem == true || blnMixItem == 'true'))) {
									// Log itemType before checking for serialized item types
									log.debug({
										title: 'itemType - serialized check (putaway/all path)',
										details: itemType
									});
									if (itemType == "serializedinventoryitem" || itemType == "serializedassemblyitem") {
										binValidateArray.errorMessage = '';
										binValidateArray.isValid = true;
										binValidateArray.custparam_enterToBin = toBinInternalId;
										binValidateArray.custparam_enterQty = Number(Big(scannedQuantity) * (stockConversionRate)); //convert the calculated value to Number,since when we keep this value into custparam_enterQty array invalid string is passing to next screen other than acutal value

										var serialSearch = search.load({
											id: 'customsearch_wmsse_serialdetails_search',
										});
										var serailFilters = serialSearch.filters;

										serailFilters.push(search.createFilter({
											name: 'custrecord_wmsse_ser_status',
											operator: search.Operator.IS,
											values: false
										}));
										serailFilters.push(search.createFilter({
											name: 'custrecord_wmsse_ser_tasktype',
											operator: search.Operator.ANYOF,
											values: '9'
										}));
										serailFilters.push(search.createFilter({
											name: 'custrecord_wmsse_ser_bin',
											operator: search.Operator.ANYOF,
											values: toBinInternalId
										}));
										serialSearch.filters = serailFilters;
										var serialSearchResults = utility.getSearchResultInJSON(serialSearch);

										if (serialSearchResults.length > 0) {
											for (var j in serialSearchResults) {
												var TempRecord = serialSearchResults[j];
												var serialRec = record.load({
													type: 'customrecord_wmsse_serialentry',
													id: TempRecord.id
												});
												serialRec.setValue({
													fieldId: 'id',
													value: TempRecord.id
												});
												serialRec.setValue({
													fieldId: 'name',
													value: TempRecord.name
												});
												serialRec.setValue({
													fieldId: 'custrecord_wmsse_ser_note1',
													value: 'because of discontinue of serial number scanning we have marked this serial number as closed'
												});
												serialRec.setValue({
													fieldId: 'custrecord_wmsse_ser_status',
													value: true
												});
												serialRec.save();
											}

										}
									}
								}

							}
						}
					}

					if (isValidBin) {
						if (putawayAll == 'putawayAll') {

							if ((utility.isValueValid(fromBinName) || utility.isValueValid(fromLocUseBinsFlag)) && utility.isValueValid(binName) &&
								utility.isValueValid(itemType) && (utility.isValueValid(fromBinInternalId) || utility.isValueValid(fromLocUseBinsFlag)) &&
								utility.isValueValid(itemInternalId) && utility.isValueValid(warehouseLocationId)) {


								if ((objInvDetails.length == 0 && (blnMixItem == false || blnMixItem == "false")) ||
									(blnMixItem == true || blnMixItem == 'true')) {

									if (processType == 'inventoryTransfer') {
										var invtransferObj = {};
										invtransferObj.itemType = itemType;
										invtransferObj.whLocation = warehouseLocationId;
										invtransferObj.towhLocation = toWarehouseLocationId;
										invtransferObj.itemId = itemInternalId;
										invtransferObj.fromBinId = fromBinInternalId;
										invtransferObj.toBinId = toBinInternalId;
										invtransferObj.actualBeginTime = actualBeginTime;
										invtransferObj.units = stockUnitName;
										invtransferObj.stockConversionRate = stockConversionRate;
										invtransferObj.fromLocUseBinsFlag = fromLocUseBinsFlag;

										impactRec = invtUtility.transferallInvTransfer(invtransferObj);

										if (utility.isValueValid(impactRec.inventoryCountId)) {
											invTransferArr.push(impactRec.inventoryCountId);
										} else {
											invTransferArr.push();
										}

										if (utility.isValueValid(impactRec.opentaskId)) {
											openTaskArr.push(impactRec.opentaskId);
										} else {
											openTaskArr.push();
										}
										impactedRecords.inventorytransfer = invTransferArr;
										impactedRecords.customrecord_wmsse_trn_opentask = openTaskArr;
									} else {
										impactRec = fnPutawayallBinTransfer(itemType, warehouseLocationId, itemInternalId, fromBinInternalId, toBinInternalId, actualBeginTime, stockUnitName, stockConversionRate, lotInternalId, lotName);

										if (utility.isValueValid(impactRec.inventoryCountId)) {
											binTransferArr.push(impactRec.inventoryCountId);
										} else {
											binTransferArr.push();
										}

										if (utility.isValueValid(impactRec.opentaskId)) {
											openTaskArr.push(impactRec.opentaskId);
										} else {
											openTaskArr.push();
										}
										impactedRecords.bintransfer = binTransferArr;
										impactedRecords.customrecord_wmsse_trn_opentask = openTaskArr;
									}
								} else {
									log.debug('error 440', 'error');
									binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_TOBINVALIDATE.INVALID_BIN');
									binValidateArray.isValid = false;
								}
							}
						} else {

							log.debug({ title: 'for validation', details: 'scannedQuantity: ' + scannedQuantity + ', fromBinName: ' + fromBinName + ', binName: ' + binName + ', itemType: ' + itemType + ', blnMixItem: ' + blnMixItem + ', blnMixLot: ' + blnMixLot + ', fromBinInternalId: ' + fromBinInternalId + ', itemInternalId: ' + itemInternalId + ', warehouseLocationId: ' + warehouseLocationId });

							if (utility.isValueValid(scannedQuantity) && (utility.isValueValid(fromBinName) || utility.isValueValid(fromLocUseBinsFlag)) && utility.isValueValid(binName) &&
								utility.isValueValid(itemType) && utility.isValueValid(blnMixItem) &&
								utility.isValueValid(blnMixLot) && (utility.isValueValid(fromBinInternalId) || utility.isValueValid(fromLocUseBinsFlag)) &&
								utility.isValueValid(itemInternalId) && utility.isValueValid(warehouseLocationId)) {

								var serialarr = [];
								if (utility.isValueValid(binName)) {
									var objInvDetails = [];
									if ((objInvDetails.length == 0 && (blnMixItem == false || blnMixItem == "false")) ||
										(blnMixItem == true || blnMixItem == 'true')) {
										if (itemType == "serializedinventoryitem" || itemType == "serializedassemblyitem") {
											if (typeof serialString === 'string') {
												var serialObj = JSON.parse(serialString);
												serialarr.push(serialObj.serial_number);

											} else {
												for (var serialIndex in serialString) {
													var serialObj = JSON.parse(serialString[serialIndex]);
													serialarr.push(serialObj.serial_number);
												}
											}

											if (serialarr != null && serialarr != '') {
												for (var serialNo = 0; serialNo < serialarr.length; serialNo++) {

													var getSerialNo = serialarr[serialNo];

													var serialSearch = search.load({
														id: 'customsearch_wmsse_serialdetails_search',
													});
													var serailFilters = serialSearch.filters;

													serailFilters.push(search.createFilter({
														name: 'custrecord_wmsse_ser_no',
														operator: search.Operator.IS,
														values: getSerialNo
													}));

													serailFilters.push(search.createFilter({
														name: 'custrecord_wmsse_ser_status',
														operator: search.Operator.IS,
														values: false
													}));
													serailFilters.push(search.createFilter({
														name: 'custrecord_wmsse_ser_tasktype',
														operator: search.Operator.ANYOF,
														values: '9'
													}));
													serailFilters.push(search.createFilter({
														name: 'custrecord_wmsse_ser_bin',
														operator: search.Operator.ANYOF,
														values: toBinInternalId
													}));
													serialSearch.filters = serailFilters;
													var SrchRecordTmpSerial = utility.getSearchResultInJSON(serialSearch);
													if (SrchRecordTmpSerial.length > 0) {
														binValidateArray.errorMessage = translator.getTranslationString("Serial# already scanned");
														log.debug('error 506', 'error');
														binValidateArray.isValid = false;
														return binValidateArray;
													}
													var customrecord = record.create({
														type: 'customrecord_wmsse_serialentry'
													});
													customrecord.setValue({
														fieldId: 'name',
														value: getSerialNo
													});
													customrecord.setValue({
														fieldId: 'custrecord_wmsse_ser_item',
														value: itemInternalId
													});
													customrecord.setValue({
														fieldId: 'custrecord_wmsse_ser_qty',
														value: 1
													});
													customrecord.setValue({
														fieldId: 'custrecord_wmsse_ser_no',
														value: getSerialNo
													});
													customrecord.setValue({
														fieldId: 'custrecord_wmsse_ser_status',
														value: false
													});
													customrecord.setValue({
														fieldId: 'custrecord_wmsse_ser_bin',
														value: toBinInternalId
													});
													customrecord.setValue({
														fieldId: 'custrecord_wmsse_ser_tasktype',
														value: 9
													});
													customrecord.save({
														enableSourcing: false,
														ignoreMandatoryFields: true
													});

												}
											}
										}
										log.debug({
											title: 'itemType',
											details: itemType
										});
										//below code commented, because Scannedquantity is already converted in previous screen.
										//var binTransferQty = Number((Big(scannedQuantity).mul(stockConversionRate)).toFixed(8));
										var binTransferQty = Number((Big(scannedQuantity)).toFixed(8));
										log.debug({
											title: 'binTransferQty',
											details: binTransferQty
										});
										log.debug({
											title: 'scannedQuantity',
											details: scannedQuantity
										});
										var tallyScanObj = {};
										if (processType == 'inventoryTransfer') {
											binTransferQty = Number((Big(scannedQuantity).div(stockConversionRate)).toFixed(8));
											var openTaskQty = Number((Big(scannedQuantity).div(stockConversionRate)).toFixed(8));

											if ((utility.isValueValid(tallyLoopObj)) && (itemType != "serializedinventoryitem" && itemType != "serializedassemblyitem")) {
												// Log itemType before building tallyScanObj for inventory transfer
												log.debug({
													title: 'itemType - before buildObjectFromTallyLoopObj (inv transfer)',
													details: itemType
												});

												tallyScanObj = invtUtility.buildObjectFromTallyLoopObj(isTallyScanRequired, itemType, tallyLoopObj, tallyScanBarCodeQty);
												log.debug('tallyScanObj for inv transfer', tallyScanObj);
											}
											impactRec = fnInvTransfer(requestParams, itemType, warehouseLocationId, toWarehouseLocationId, itemInternalId, binTransferQty, fromBinInternalId,
												toBinInternalId, lotName, actualBeginTime, stockUnitName, stockConversionRate, openTaskQty, tallyScanObj, department, customer, preparedBy, deliveryDate, invTranID, RMissuance, inspectedBy, memo, DRnumber, issuedBy, wipitemName, lineNo);
											log.debug('fninvtransfer', impactRec);

											if (utility.isValueValid(impactRec.success) && impactRec.success == false) {
												log.debug('error 588', impactRec.message);
												binValidateArray.errorMessage = impactRec.message;
												binValidateArray.isValid = false;
												return binValidateArray;
											}

											if (utility.isValueValid(impactRec.inventoryCountId)) {
												invTransferArr.push(impactRec.inventoryCountId);
											} else {
												invTransferArr.push();
											}

											if (utility.isValueValid(impactRec.opentaskId)) {
												openTaskArr.push(impactRec.opentaskId);
											} else {
												openTaskArr.push();
											}
											impactedRecords._ignoreUpdate = false;
											impactedRecords.inventorytransfer = invTransferArr;
											impactedRecords.customrecord_wmsse_trn_opentask = openTaskArr;
										} else {

											var openTaskQty = Number((Big(scannedQuantity).div(stockConversionRate)).toFixed(8));

											if ((isTallyScanRequired) && (itemType != "serializedinventoryitem" && itemType != "serializedassemblyitem")) {
												// Log itemType before building tallyScanObj for bin transfer
												log.debug({
													title: 'itemType - before buildObjectFromTallyLoopObj (bin transfer)',
													details: itemType
												});

												tallyScanObj = invtUtility.buildObjectFromTallyLoopObj(isTallyScanRequired, itemType, tallyLoopObj, tallyScanBarCodeQty);
												log.debug('tallyScanObj', tallyScanObj);
											}
											impactRec = fnBinTransfer(itemType, warehouseLocationId, itemInternalId, binTransferQty, fromBinInternalId, toBinInternalId, lotName, actualBeginTime, stockUnitName,
												stockConversionRate, openTaskQty, tallyScanObj, processType);

											if (utility.isValueValid(impactRec.inventoryCountId)) {
												binTransferArr.push(impactRec.inventoryCountId);
											} else {
												binTransferArr.push();
											}

											if (utility.isValueValid(impactRec.opentaskId)) {
												openTaskArr.push(impactRec.opentaskId);
											} else {
												openTaskArr.push();
											}
											impactedRecords._ignoreUpdate = false;
											impactedRecords.customrecord_wmsse_trn_opentask = openTaskArr;
											impactedRecords.bintransfer = binTransferArr;
										}

									}

								} else {
									log.debug('error 596', 'error');
									binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_TOBINVALIDATE.INVALID_BIN');
									binValidateArray.isValid = false;
								}
							} else {
								log.debug('error 602', 'error');
								binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_TOBINVALIDATE.INVALID_BIN');
								binValidateArray.isValid = false;
							}

						}

						labelRecArr.push();
						extlabelRecArr.push();
						impactedRecords.customrecord_wmsse_labelprinting = labelRecArr;
						impactedRecords.customrecord_wmsse_ext_labelprinting = extlabelRecArr;

						binValidateArray.impactedRecords = impactedRecords;
						binValidateArray.isValid = true;
						log.debug({
							title: 'impactedRecords :',
							details: impactedRecords
						});
					} else {
						log.debug('else error 619', 'error');
						if (!utility.isValueValid(binValidateArray.errorMessage))
							binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_TOBINVALIDATE.INVALID_BIN');
						binValidateArray.isValid = false;
					}
				} else {
					log.debug('else error 626', 'error');
					binValidateArray.errorMessage = translator.getTranslationString('INVENTORY_TOBINVALIDATE.INVALID_BIN');
					binValidateArray.isValid = false;
				}
			} catch (e) {
				log.debug('final catch', e);
				binValidateArray.isValid = false;
				binValidateArray.errorMessage = e.message;
				log.error({
					title: 'errorMessage',
					details: e.message + " Stack :" + e.stack
				});
				log.error({
					title: 'debugString',
					details: debugString
				});
			}

			return binValidateArray;

		}

		function fnPutawayallBinTransfer(itemType, warehouseLocationId, itemInternalId, fromBinInternalId, toBinInternalId, actualBeginTime, stockUnitName, stockConversionRate, lotInternalId, lotName) {
			var bintransferObj = {};
			var impactRec = {};

			// Log itemType at entry of fnPutawayallBinTransfer
			log.debug({
				title: 'fnPutawayallBinTransfer - entry itemType',
				details: itemType
			});

			bintransferObj.itemType = itemType;
			bintransferObj.whLocation = warehouseLocationId;
			bintransferObj.itemId = itemInternalId;
			bintransferObj.fromBinId = fromBinInternalId;
			bintransferObj.toBinId = toBinInternalId;
			bintransferObj.actualBeginTime = actualBeginTime;
			bintransferObj.units = stockUnitName;
			bintransferObj.stockConversionRate = stockConversionRate;
			if (utility.isInvStatusFeatureEnabled()) {
				bintransferObj.batchno = lotInternalId;
			} else {
				bintransferObj.batchno = lotName;
			}
			impactRec = invtUtility.putawayallBinTransfer(bintransferObj);
			return impactRec;
		}

		function fnInvTransfer(requestParams, itemType, warehouseLocationId, toWarehouseLocationId, itemInternalId, binTransferQty, fromBinInternalId, toBinInternalId, lotName, actualBeginTime, stockUnitName, stockConversionRate, openTaskQty, tallyScanObj, department, customer, preparedBy, deliveryDate, invTranID, RMissuance, inspectedBy, memo, DRnumber, issuedBy, wipitemName, lineNo) {
			var invtransferObj = {};
			var impactRec = {};

			// Log itemType and key params at entry of fnInvTransfer
			log.debug({
				title: 'fnInvTransfer - entry',
				details: {
					itemType: itemType,
					binTransferQty: binTransferQty,
					fromBinInternalId: fromBinInternalId,
					toBinInternalId: toBinInternalId,
					DRnumber: DRnumber
				}
			});

			invtransferObj.department = department;
			invtransferObj.customer = customer;
			invtransferObj.preparedBy = preparedBy;
			invtransferObj.inspectedBy = inspectedBy;
			invtransferObj.DRnumber = DRnumber;
			invtransferObj.invTranID = invTranID;
			invtransferObj.deliveryDate = deliveryDate.value;
			invtransferObj.issuedBy = issuedBy;
			invtransferObj.itemType = itemType;
			invtransferObj.whLocation = warehouseLocationId;
			invtransferObj.towhLocation = toWarehouseLocationId;
			invtransferObj.itemId = itemInternalId;
			invtransferObj.quantity = binTransferQty;
			if (utility.isValueValid(fromBinInternalId)) {
				invtransferObj.fromBinId = fromBinInternalId;
			}
			if (utility.isValueValid(toBinInternalId)) {
				invtransferObj.toBinId = toBinInternalId;
			}
			invtransferObj.batchno = lotName;
			invtransferObj.actualBeginTime = actualBeginTime;
			invtransferObj.units = stockUnitName;
			invtransferObj.stockConversionRate = stockConversionRate;
			invtransferObj.opentaskQty = openTaskQty;
			invtransferObj.wipitemName = wipitemName;
			invtransferObj.lineNo = lineNo;
			if (memo)
				invtransferObj.memo = memo;
			if (RMissuance == 'T')
				invtransferObj.RMissuance = RMissuance;
			if (toWarehouseLocationId == 922) {
				invtransferObj.inspectionNum = requestParams.inspectionNum;
				invtransferObj.DateInspected = new Date(Date.parse(requestParams.DateInspected));
				invtransferObj.DateReceived = new Date(Date.parse(requestParams.DateReceived));

				invtransferObj.blottedPrint = requestParams.blottedPrint;
				invtransferObj.broken = requestParams.broken;
				invtransferObj.brokenTextImage = requestParams.brokenTextImage;
				invtransferObj.burnt = requestParams.burnt;
				invtransferObj.bursting = requestParams.bursting;
				invtransferObj.chipOff = requestParams.chipOff;
				invtransferObj.closeGap = requestParams.closeGap;
				invtransferObj.crowFeet = requestParams.crowFeet;
				invtransferObj.damaged = requestParams.damaged;
				invtransferObj.deadStock = requestParams.deadStock;
				invtransferObj.deformed = requestParams.deformed;
				invtransferObj.delaminated = requestParams.delaminated;
				invtransferObj.dent = requestParams.dent;
				invtransferObj.detachedCushion = requestParams.detachedCushion;
				invtransferObj.detachedInsertPad = requestParams.detachedInsertPad;
				invtransferObj.dirtyStain = requestParams.dirtyStain;
				invtransferObj.discoloration = requestParams.discoloration;
				invtransferObj.doublePanel = requestParams.doublePanel;
				invtransferObj.doubleStitch = requestParams.doubleStitch;
				invtransferObj.endOfLife = requestParams.endOfLife;
				invtransferObj.excessGlue = requestParams.excessGlue;
				invtransferObj.extraFold = requestParams.extraFold;
				invtransferObj.fadedCharacter = requestParams.fadedCharacter;
				invtransferObj.fisheye = requestParams.fisheye;
				invtransferObj.ghosting = requestParams.ghosting;
				invtransferObj.glueStain = requestParams.glueStain;
				invtransferObj.inkStain = requestParams.inkStain;
				invtransferObj.invertedDiecut = requestParams.invertedDiecut;
				invtransferObj.invertedPrint = requestParams.invertedPrint;
				invtransferObj.lineMark = requestParams.lineMark;
				invtransferObj.misalignCreasing = requestParams.misalignCreasing;
				invtransferObj.misalignDiecut = requestParams.misalignDiecut;
				invtransferObj.misalignGlue = requestParams.misalignGlue;
				invtransferObj.misalignPrint = requestParams.misalignPrint;
				invtransferObj.misalignSlot = requestParams.misalignSlot;
				invtransferObj.misalignStitch = requestParams.misalignStitch;
				invtransferObj.missingCharacter = requestParams.missingCharacter;
				invtransferObj.missingPart = requestParams.missingPart;
				invtransferObj.missingPrint = requestParams.missingPrint;
				invtransferObj.mixedPanel = requestParams.mixedPanel;
				invtransferObj.mixingUncutCut = requestParams.mixingUncutCut;
				invtransferObj.noGlue = requestParams.noGlue;
				invtransferObj.offColor = requestParams.offColor;
				invtransferObj.offShade = requestParams.offShade;
				invtransferObj.offShoot = requestParams.offShoot;
				invtransferObj.offSpecs = requestParams.offSpecs;
				invtransferObj.oilStain = requestParams.oilStain;
				invtransferObj.oldModel = requestParams.oldModel;
				invtransferObj.oldRevision = requestParams.oldRevision;
				invtransferObj.others = requestParams.others;
				invtransferObj.overlap = requestParams.overlap;
				invtransferObj.overlapPrint = requestParams.overlapPrint;
				invtransferObj.paperStain = requestParams.paperStain;
				invtransferObj.peelOff = requestParams.peelOff;
				invtransferObj.poorDetaching = requestParams.poorDetaching;
				invtransferObj.poorPrint = requestParams.poorPrint;
				invtransferObj.poorSlotBulging = requestParams.poorSlotBulging;
				invtransferObj.punctured = requestParams.punctured;
				invtransferObj.rework = requestParams.rework;
				invtransferObj.rollerMarks = requestParams.rollerMarks;
				invtransferObj.sample = requestParams.sample;
				invtransferObj.scoring = requestParams.scoring;
				invtransferObj.scratches = requestParams.scratches;
				invtransferObj.scum = requestParams.scum;
				invtransferObj.shallowCreasing = requestParams.shallowCreasing;
				invtransferObj.shortSingleFace = requestParams.shortSingleFace;
				invtransferObj.skipProcess = requestParams.skipProcess;
				invtransferObj.smearedPrint = requestParams.smearedPrint;
				invtransferObj.spot = requestParams.spot;
				invtransferObj.tearOff = requestParams.tearOff;
				invtransferObj.tornLiner = requestParams.tornLiner;
				invtransferObj.unevenCut = requestParams.unevenCut;
				invtransferObj.warp = requestParams.warp;
				invtransferObj.weakGlue = requestParams.weakGlue;
				invtransferObj.wet = requestParams.wet;
				invtransferObj.whitening = requestParams.whitening;
				invtransferObj.wideGap = requestParams.wideGap;
				invtransferObj.wornOut = requestParams.wornOut;
				invtransferObj.wrinkled = requestParams.wrinkled;
				invtransferObj.wrongActualVsDrawing = requestParams.wrongActualVsDrawing;
				invtransferObj.wrongAssy = requestParams.wrongAssy;
				invtransferObj.wrongCore = requestParams.wrongCore;
				invtransferObj.wrongDiecut = requestParams.wrongDiecut;
				invtransferObj.wrongDimension = requestParams.wrongDimension;
				invtransferObj.wrongGain = requestParams.wrongGain;
				invtransferObj.wrongLotLabel = requestParams.wrongLotLabel;
				invtransferObj.wrongMaterial = requestParams.wrongMaterial;
				invtransferObj.wrongOrientation = requestParams.wrongOrientation;
				invtransferObj.wrongPrint = requestParams.wrongPrint;
			}

			if (tallyScanObj.isTallyScanRequired) {
				invtransferObj.isTallyScanRequired = tallyScanObj.isTallyScanRequired;
				invtransferObj.lotArray = tallyScanObj.lotArray;
				invtransferObj.tallyQtyArr = tallyScanObj.tallyQtyArr;
				invtransferObj.statusArray = tallyScanObj.statusArray;
				invtransferObj.quantity = tallyScanObj.tallyScanBarCodeQty;
			}

			impactRec = invtUtility.inventoryInvTransfer(invtransferObj);
			return impactRec;
		}

		function fnBinTransfer(itemType, warehouseLocationId, itemInternalId, binTransferQty, fromBinInternalId, toBinInternalId,
			lotName, actualBeginTime, stockUnitName, stockConversionRate, openTaskQty, tallyScanObj, processType) {
			var bintransferObj = {};
			var impactRec = {};

			// Log itemType and key params at entry of fnBinTransfer
			log.debug({
				title: 'fnBinTransfer - entry',
				details: {
					itemType: itemType,
					binTransferQty: binTransferQty,
					fromBinInternalId: fromBinInternalId,
					toBinInternalId: toBinInternalId,
					processType: processType
				}
			});

			bintransferObj.itemType = itemType;
			bintransferObj.whLocation = warehouseLocationId;
			bintransferObj.itemId = itemInternalId;
			bintransferObj.quantity = binTransferQty;
			bintransferObj.fromBinId = fromBinInternalId;
			bintransferObj.toBinId = toBinInternalId;
			bintransferObj.batchno = lotName;
			bintransferObj.actualBeginTime = actualBeginTime;
			bintransferObj.units = stockUnitName;
			bintransferObj.stockConversionRate = stockConversionRate;
			bintransferObj.opentaskQty = openTaskQty;
			bintransferObj.processType = processType;

			if (tallyScanObj.isTallyScanRequired) {
				bintransferObj.isTallyScanRequired = tallyScanObj.isTallyScanRequired;
				bintransferObj.lotArray = tallyScanObj.lotArray;
				bintransferObj.tallyQtyArr = tallyScanObj.tallyQtyArr;
				bintransferObj.statusArray = tallyScanObj.statusArray;
				if (parseFloat(tallyScanObj.tallyScanBarCodeQty) > 0) {
					bintransferObj.quantity = Number(Big(tallyScanObj.tallyScanBarCodeQty).mul(stockConversionRate));
				}
			}

			impactRec = invtUtility.inventoryBinTransfer(bintransferObj);

			return impactRec;
		}

		return {
			'post': doPost

		};

	}
);