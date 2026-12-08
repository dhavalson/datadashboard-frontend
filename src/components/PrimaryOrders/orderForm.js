import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import '../../app.css';
import { fetchNextSequence } from '../../redux/primaryOrderSlice';
import { useSelector, useDispatch } from 'react-redux';
import api from '../../api';

export default function OrderForm({
  INITIAL_PRODUCTS = [],
  DISTRIBUTORS = [],
  // DISTRI_ALLOWED_GROUP = {},
  SIZES = [],
  onSaveComplete,
  selectedDistributor = null,
  setSelectedDistributor = null
}) {
  // Component States
  // const [selectedDistributor, setSelectedDistributor] = useState(null);
  const [orderCounter, setOrderCounter] = useState(1);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [quantities, setQuantities] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isHovered, setIsHovered] = useState(false); // 👈 State for hover effect
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [popupMessage, setPopupMessage] = useState(null)

  const [filters, setFilters] = useState({ primary_category: '', secondary_category: '', display_category: '', standard_unit: '' });

  const { paddedCounter, sequenceLoading, error } = useSelector(
    (state) => state.primaryOrders || {}
  );
  const { user } = useSelector((state) => state.auth || {});

  const dispatch = useDispatch();

  // Fetch next sequence on mount
  useEffect(() => {
    dispatch(fetchNextSequence());
  }, [dispatch]);

  useEffect(() => {
    if (!showSuccessPopup) return;

    const timer = setTimeout(() => {
      setShowSuccessPopup(false);

    }, 2500); // disappears after 2.5 seconds

    return () => clearTimeout(timer);
  }, [showSuccessPopup]);

  const orderNumber = useMemo(() => {
    return `XYPO/26-27/${paddedCounter || String(orderCounter).padStart(5, '0')}`;
  }, [orderCounter, paddedCounter]);

  // Memoized Unfiltered Products Matrix
  // const unfilteredProductsMatrix = useMemo(() => {
  //   if (!selectedDistributor) return [];

  //   const allowedCategoriesRaw = selectedDistributor?.allowed_category || [];
  //   const allowedGroupsForCurrentDist = (
  //     Array.isArray(allowedCategoriesRaw)
  //       ? allowedCategoriesRaw
  //       : String(allowedCategoriesRaw).split(',')
  //   )
  //     .map((cat) => String(cat).trim().toLowerCase())
  //     .filter(Boolean);

  //   const productsArray = Array.isArray(INITIAL_PRODUCTS)
  //     ? INITIAL_PRODUCTS
  //     : INITIAL_PRODUCTS?.data || [];

  //   const rawFilteredRows = productsArray.filter((product) => {
  //     const productPrimaryCat = String(product?.primary_category || '').trim().toLowerCase();
  //     return (
  //       allowedGroupsForCurrentDist.length === 0 ||
  //       allowedGroupsForCurrentDist.includes(productPrimaryCat)
  //     );
  //   });

  //   const groupedMatrixMap = {};

  //   rawFilteredRows.forEach((row) => {
  //     const groupKey = row.display_category;

  //     if (!groupedMatrixMap[groupKey]) {
  //       groupedMatrixMap[groupKey] = {
  //         id: groupKey,
  //         srNo: Object.keys(groupedMatrixMap).length + 1,
  //         productDivision: row.product_division || '',
  //         primaryCategory: row.primary_category || '',
  //         secondaryCategory: row.secondary_category || '',
  //         displayCategory: row.display_category || '',
  //         standardUnit: row.standard_unit || '',
  //         hsnCode: row.hsn_code || '',
  //         ptd: Number(row.ptd) || 0,
  //         mrp: Number(row.mrp) || 0,
  //         conversion_factor: row.standard_unit_conversion_factor || row.conversion_factor || 5,
  //         colour: row.colour,
  //         alternateCategory: row.alternate_category,
  //         std_unit: row.standard_unit,
  //         gst: row.gst,
  //         sizeIdMap: {},
  //         allowedSizes: [],
  //         activeSizes: []
  //       };
  //     }

  //     const sizeVariant = (row.variant || '').trim();
  //     const variantKey = row.product_code || row.id;

  //     if (sizeVariant) {
  //       groupedMatrixMap[groupKey].sizeIdMap[sizeVariant] = variantKey;

  //       if (!groupedMatrixMap[groupKey].allowedSizes.includes(sizeVariant)) {
  //         groupedMatrixMap[groupKey].allowedSizes.push(sizeVariant);
  //       }

  //       if (
  //         row.status === 'Active' &&
  //         !groupedMatrixMap[groupKey].activeSizes.includes(sizeVariant)
  //       ) {
  //         groupedMatrixMap[groupKey].activeSizes.push(sizeVariant);
  //       }
  //     }
  //   });

  //   return Object.values(groupedMatrixMap);
  // }, [INITIAL_PRODUCTS, selectedDistributor]);

  // Automatically select the first distributor ONLY once when DISTRIBUTORS loads
  // useEffect(() => {
  //   if (DISTRIBUTORS?.length > 0 && !selectedDistributor) {
  //     setSelectedDistributor(DISTRIBUTORS[0]);
  //   }
  // }, [DISTRIBUTORS?.length, selectedDistributor]);

  // Initialize Quantities ONLY when INITIAL_PRODUCTS length changes
  const normalizeCategoryList = (raw) => {
    if (!raw) return [];
    const items = Array.isArray(raw)
      ? raw
      : String(raw)
        .replace(/[{}[\]"]/g, '')
        .split(/[,|/]+/);

    return items.map((cat) => String(cat).trim().toLowerCase()).filter(Boolean);
  };

  const matchesAllowedDistributorCategories = (product, allowedGroups) => {
    if (!Array.isArray(allowedGroups) || allowedGroups.length === 0) {
      return false;
    }

    const allowedSet = new Set(allowedGroups);
    const prodCategories = normalizeCategoryList(product?.distributor_allowed_category);
    return prodCategories.some((cat) => allowedSet.has(cat));
  };

  const buildGroupedMatrix = (rows, shouldApplyUiFilters = false) => {
    const groupedMatrixMap = {};

    rows.forEach((row) => {
      if (shouldApplyUiFilters) {
        const matchesSecondaryCategory = String(row?.secondary_category || '')
          .toLowerCase()
          .includes(String(filters?.secondary_category || '').toLowerCase());

        const matchesDisplayCategory = String(row?.display_category || '')
          .toLowerCase()
          .includes(String(filters?.display_category || '').toLowerCase());

        const matchesStandardUnit = String(row?.standard_unit || '')
          .toLowerCase()
          .includes(String(filters?.standard_unit || '').toLowerCase());

        if (!matchesSecondaryCategory || !matchesDisplayCategory || !matchesStandardUnit) {
          return;
        }
      }

      const groupKey = row.display_category || row.product_name;
      if (!groupKey) return;

      if (!groupedMatrixMap[groupKey]) {
        groupedMatrixMap[groupKey] = {
          id: groupKey,
          srNo: Object.keys(groupedMatrixMap).length + 1,
          productDivision: row.product_division || '',
          primaryCategory: row.primary_category || '',
          secondaryCategory: row.secondary_category || '',
          displayCategory: row.display_category || '',
          standardUnit: row.standard_unit || '',
          hsnCode: row.hsn_code || '',
          ptd: Number(row.ptd) || 0,
          mrp: Number(row.mrp) || 0,
          conversion_factor: row.standard_unit_conversion_factor || row.conversion_factor || 5,
          colour: row.colour,
          alternateCategory: row.alternate_category,
          std_unit: row.standard_unit,
          gst: row.gst,
          sizeIdMap: {},
          allowedSizes: [],
          activeSizes: [],
        };
      }

      const sizeVariant = (row.variant || '').trim();
      const variantKey = row.product_code || row.id;

      if (sizeVariant) {
        groupedMatrixMap[groupKey].sizeIdMap[sizeVariant] = variantKey;

        if (!groupedMatrixMap[groupKey].allowedSizes.includes(sizeVariant)) {
          groupedMatrixMap[groupKey].allowedSizes.push(sizeVariant);
        }

        if (
          String(row.status || '').trim().toLowerCase() === 'active' &&
          !groupedMatrixMap[groupKey].activeSizes.includes(sizeVariant)
        ) {
          groupedMatrixMap[groupKey].activeSizes.push(sizeVariant);
        }
      }
    });

    return Object.values(groupedMatrixMap);
  };

  const baseDistributorProducts = useMemo(() => {
    if (!selectedDistributor) return [];

    const allowedGroupsForCurrentDist = normalizeCategoryList(
      selectedDistributor?.allowed_category
    );

    if (allowedGroupsForCurrentDist.length === 0) {
      return [];
    }

    const productsArray = Array.isArray(INITIAL_PRODUCTS)
      ? INITIAL_PRODUCTS
      : INITIAL_PRODUCTS?.data || [];

    return productsArray.filter((product) =>
      matchesAllowedDistributorCategories(product, allowedGroupsForCurrentDist)
    );
  }, [INITIAL_PRODUCTS, selectedDistributor]);

  const unfilteredProductsMatrix = useMemo(
    () => buildGroupedMatrix(baseDistributorProducts, false),
    [baseDistributorProducts]
  );

  const groupedProductsMatrix = useMemo(
    () => buildGroupedMatrix(baseDistributorProducts, true),
    [baseDistributorProducts, filters]
  );
  useEffect(() => {
    if (INITIAL_PRODUCTS.length > 0) {
      const initialQty = {};
      INITIAL_PRODUCTS.forEach((p) => {
        const variantKey = p.product_code || p.id;
        initialQty[variantKey] = '';
      });
      setQuantities(initialQty);
    }
  }, [INITIAL_PRODUCTS.length]);

  // Memoized Products Matrix mapped to productmaster schema
  // const groupedProductsMatrix = useMemo(() => {
  //   if (!selectedDistributor) return [];

  //   const allowedCategoriesRaw = selectedDistributor?.allowed_category || [];
  //   const allowedGroupsForCurrentDist = (
  //     Array.isArray(allowedCategoriesRaw)
  //       ? allowedCategoriesRaw
  //       : String(allowedCategoriesRaw).split(',')
  //   )
  //     .map((cat) => String(cat).trim().toLowerCase())
  //     .filter(Boolean);

  //   const productsArray = Array.isArray(INITIAL_PRODUCTS)
  //     ? INITIAL_PRODUCTS
  //     : INITIAL_PRODUCTS?.data || [];

  //   const rawFilteredRows = productsArray.filter((product) => {
  //     const productPrimaryCat = String(product?.primary_category || '').trim().toLowerCase();
  //     const passesDistributorGuard =
  //       allowedGroupsForCurrentDist.length === 0 ||
  //       allowedGroupsForCurrentDist.includes(productPrimaryCat);

  //     const matchesSecondaryCategory = String(product?.secondary_category || '')
  //       .toLowerCase()
  //       .includes(String(filters?.secondary_category || '').toLowerCase());

  //     const matchesDisplayCategory = String(product?.display_category || '')
  //       .toLowerCase()
  //       .includes(String(filters?.display_category || '').toLowerCase());

  //     const matchesStandardUnit = String(product?.standard_unit || '')
  //       .toLowerCase()
  //       .includes(String(filters?.standard_unit || '').toLowerCase());

  //     return (
  //       passesDistributorGuard &&
  //       matchesSecondaryCategory &&
  //       matchesDisplayCategory &&
  //       matchesStandardUnit
  //     );
  //   });

  //   const groupedMatrixMap = {};

  //   rawFilteredRows.forEach((row) => {
  //     const groupKey = row.display_category || row.product_name;

  //     if (!groupedMatrixMap[groupKey]) {
  //       groupedMatrixMap[groupKey] = {
  //         id: groupKey,
  //         srNo: Object.keys(groupedMatrixMap).length + 1,
  //         productDivision: row.product_division || '',
  //         primaryCategory: row.primary_category || '',
  //         secondaryCategory: row.secondary_category || '',
  //         displayCategory: row.display_category || '',
  //         standardUnit: row.standard_unit || '',
  //         hsnCode: row.hsn_code || '',
  //         ptd: Number(row.ptd) || 0,
  //         mrp: Number(row.mrp) || 0,
  //         conversion_factor: row.standard_unit_conversion_factor || row.conversion_factor || 5,
  //         colour: row.colour,
  //         alternateCategory: row.alternate_category,
  //         std_unit: row.standard_unit,
  //         sizeIdMap: {},
  //         allowedSizes: [],
  //         activeSizes: []
  //       };
  //     }

  //     const sizeVariant = (row.variant || '').trim();
  //     const variantKey = row.product_code || row.id;

  //     if (sizeVariant) {
  //       groupedMatrixMap[groupKey].sizeIdMap[sizeVariant] = variantKey;

  //       if (!groupedMatrixMap[groupKey].allowedSizes.includes(sizeVariant)) {
  //         groupedMatrixMap[groupKey].allowedSizes.push(sizeVariant);
  //       }

  //       if (
  //         row.status === 'Active' &&
  //         !groupedMatrixMap[groupKey].activeSizes.includes(sizeVariant)
  //       ) {
  //         groupedMatrixMap[groupKey].activeSizes.push(sizeVariant);
  //       }
  //     }
  //   });

  //   return Object.values(groupedMatrixMap);
  // }, [filters, INITIAL_PRODUCTS, selectedDistributor]);

  // Reset search filters on distributor change
  useEffect(() => {
    setFilters({ primary_category: '', secondary_category: '', display_category: '', standard_unit: '' });
  }, [selectedDistributor]);

  const todayDate = useMemo(() => {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }, []);

  const handleQtyChange = (targetVariantKey, value) => {
    setQuantities((prev) => ({
      ...prev,
      [targetVariantKey]: value === '' ? '' : Math.max(0, parseInt(value, 10) || 0)
    }));
  };

  const getRowTotalQty = (product) =>
    SIZES.reduce((sum, s) => sum + (Number(quantities[product.sizeIdMap[s]]) || 0), 0);

  const getRowAmount = (product) => product.ptd * getRowTotalQty(product);

  const grandTotalQty = useMemo(() => {
    return unfilteredProductsMatrix.reduce((sum, product) => {
      const conversionFactor = Number(product.conversion_factor);
      const stdUnit = String(product.standardUnit).trim().toLowerCase();

      const rowQty = SIZES.reduce((sSum, s) => {
        const qtyInput = Number(quantities[product.sizeIdMap?.[s]]) || 0;
        return sSum + qtyInput;
      }, 0);

      let adjustedRowQty = 0;
      if (stdUnit === 'box') {
        adjustedRowQty = rowQty;
      } else if (stdUnit === 'pcs' || stdUnit === 'piece') {
        adjustedRowQty = conversionFactor > 0 ? rowQty / conversionFactor : rowQty;
      } else {
        adjustedRowQty = rowQty;
      }

      return sum + adjustedRowQty;
    }, 0);
  }, [quantities, unfilteredProductsMatrix, SIZES]);

  const grandTotalAmount = useMemo(() => {
    return unfilteredProductsMatrix.reduce((sum, product) => {
      const rowQty = SIZES.reduce((sSum, s) => sSum + (Number(quantities[product.sizeIdMap?.[s]]) || 0), 0);
      const ptd = Number(product.ptd) || 0;
      return sum + (ptd * rowQty);
    }, 0);
  }, [quantities, unfilteredProductsMatrix, SIZES]);

  const activeOrderItems = useMemo(
    () => unfilteredProductsMatrix.filter((p) => getRowTotalQty(p) > 0),
    [quantities, unfilteredProductsMatrix]
  );

  const generatePayloadDataStructure = () => {
    const today = new Date();
    const formattedDate = today.toISOString().split('T')[0];
    const formattedTime = today.toTimeString().split(' ')[0];

    const items = [];

    activeOrderItems.forEach((product) => {
      // console.log(product);

      SIZES.forEach((size) => {
        const variantKey = product.sizeIdMap[size];
        const qtyValue = Number(quantities[variantKey]) || 0;

        if (qtyValue > 0) {
          const conversionFactor = product.conversion_factor || 5;
          const qtyPcs = product.std_unit == "Box" ? qtyValue * conversionFactor : qtyValue;
          const qtyBox = product.std_unit == "Box" ? qtyValue : qtyValue / conversionFactor;
          const displayCategory = product.displayCategory || "";
          const ptd = Number(product.ptd) || 0;
          const mrp = Number(product.mrp) || 0;
          const ptr = Number(product.ptr) || 0;
          const taxableValue = Number((ptd * qtyValue).toFixed(2));
          const gst = Number(product.gst || 0);
          const tax_value = Number((gst / 100 * taxableValue).toFixed(2));
          const total_value = Number((tax_value + taxableValue).toFixed(2));

          items.push({
            user: user?.name,
            order_no: orderNumber,
            order_date: formattedDate,
            order_time: formattedTime,
            distributor_code: selectedDistributor?.code || selectedDistributor?.distributor_code || '',
            distributor_name: selectedDistributor?.name || selectedDistributor?.distributor_name || '',
            product_code: variantKey,
            display_category: displayCategory,
            qty: qtyValue,
            std_unit: product.standard_unit || product.std_unit,
            qty_pcs: qtyPcs,
            qty_boxes: qtyBox,
            std_unit_conversion_factor: conversionFactor,
            mrp: mrp,
            ptd: ptd,
            ptr: ptr,
            taxable_value: taxableValue,
            gst: gst,
            tax_value: tax_value,
            total_value: total_value
          });
        }
      });
    });

    return {
      orderNo: orderNumber,
      orderDate: formattedDate,
      orderTime: formattedTime,
      distributor: selectedDistributor?.name || selectedDistributor?.distributor_name || '',
      distributorCode: selectedDistributor?.code || selectedDistributor?.distributor_code || '',
      territory: selectedDistributor?.territory || '',
      totalQty: grandTotalQty,
      taxableValue: grandTotalAmount,
      items
    };
  };

  const runExcelExportEngine = (payload) => {
    const workbook = XLSX.utils.book_new();

    const exportRows = payload.items.map((item) => ({
      'Order No': item.order_no,
      'Order Date': item.order_date,
      'Order Time': item.order_time,
      'Distributor Code': item.distributor_code,
      'Distributor Name': item.distributor_name,
      'Standard Unit': item.std_unit,
      'Product Code': item.product_code,
      // 'Variant':item.variant,
      'Qty (Boxes)': item.qty_boxes,
      'Qty (Pcs)': item.qty_pcs,
      'MRP': item.mrp,
      'PTD': item.ptd,
      'Taxable Value': item.taxable_value,
      'tax': item.tax_value,
      'Total Value': item.total_value
    }));
    // console.log(payload);


    const worksheetItems = XLSX.utils.json_to_sheet(exportRows);
    XLSX.utils.book_append_sheet(workbook, worksheetItems, 'Primary Orders');

    worksheetItems['!cols'] = [
      { wch: 25 }, { wch: 15 }, { wch: 18 }, { wch: 18 }, { wch: 20 },
      { wch: 25 }, { wch: 8 }, { wch: 12 }, { wch: 12 }, { wch: 15 },
      { wch: 15 }, { wch: 12 }
    ];

    const worksheetSummary = XLSX.utils.json_to_sheet([
      {
        'Order No': payload.orderNo,
        'Order Date': payload.orderDate,
        'Order Time': payload.orderTime,
        'Distributor Name': payload.distributor,
        'Distributor Code': payload.distributorCode,
        'Territory': payload.territory,
        'Total Qty (Box)': payload.totalQty,
        'Taxable Value': payload.taxableValue
      }
    ]);
    XLSX.utils.book_append_sheet(workbook, worksheetSummary, 'Order Summary');

    const cleanFileName = `${payload.orderNo.replace(/\//g, '-')}_${(payload.distributor || 'Order').replace(/[^a-z0-9]/gi, '_').toLowerCase()}.xlsx`;
    XLSX.writeFile(workbook, cleanFileName);
  };

  const handleSaveOrder = async () => {
    const payload = generatePayloadDataStructure();

    if (!payload.items || payload.items.length === 0) {
      alert('Cannot save an empty order!');
      return;
    }

    setIsSaving(true); // 👈 Disable button and show loading state
    try {
      const response = await api.post('/primaryorders/primaryorders/bulk', payload.items, {
        withCredentials: true
      });


      if (response.data.success) {
        runExcelExportEngine(payload);
        // alert(`Success: ${response.data.message || 'Order saved successfully!'}`);
        setShowSuccessPopup(true)
        setPopupMessage("Order placed successfully !!")

        // Fetch the fresh sequence counter from the backend instead of guessing locally
        await dispatch(fetchNextSequence());
        // setOrderCounter((prev) => prev + 1);
        setIsPreviewOpen(false);

        const resetQty = {};
        const productsArray = Array.isArray(INITIAL_PRODUCTS) ? INITIAL_PRODUCTS : INITIAL_PRODUCTS?.data || [];
        productsArray.forEach((p) => {
          const variantKey = p.product_code || p.id;
          resetQty[variantKey] = '';
        });
        setQuantities(resetQty);


        if (onSaveComplete) onSaveComplete();
      }
    } catch (error) {
      console.error('Save order error:', error);
      alert(
        'Database error saving order: ' +
        (error.response?.data?.error || error.response?.data?.message || error.message)
      );
    } finally {
      setIsSaving(false); // 👈 Re-enable button after request completes (success or error)
      setSelectedDistributor(null)
    }
  };

  return (
    <div style={{ ...styles.outerWrapper, position: 'relative' }}>
      <div
        style={{
          ...styles.cardContainer,
          opacity: isSaving ? 0.65 : 1,
          pointerEvents: isSaving ? 'none' : 'auto',
          userSelect: isSaving ? 'none' : 'auto',
        }}
        aria-busy={isSaving}
      >
        {/* COMPACT DISTRIBUTOR & ORDER HEADER */}
        <div style={styles.headerGrid}>
          {/* Left Card: Row 1 = Distributor Name + Select; Row 2 = GST Number + Territory */}
          <div style={styles.headerColLeft}>
            <div style={styles.distributorRow}>
              <label style={styles.distributorLabel}>Distributor Name:</label>
              <select
                style={styles.distributorSelect}
                disabled={isSaving}
                value={selectedDistributor?.distributor_name || ''}
                onChange={(e) =>
                  setSelectedDistributor(
                    DISTRIBUTORS.find((d) => d.distributor_name === e.target.value) || null
                  )
                }
              >
                <option value="" disabled>Select Distributor</option>
                {DISTRIBUTORS.map((d) => (
                  <option key={d.id || d.distributor_code} value={d.distributor_name}>
                    {d.distributor_name}
                  </option>
                ))}
              </select>
            </div>

            <div style={styles.metaSingleRow}>
              <div style={styles.metaPair}>
                <span style={styles.metaLabel}>GST Number:</span>
                <span style={styles.metaValue}>{selectedDistributor?.gst_no || '-'}</span>
              </div>
              <div style={styles.metaPairLast}>
                <span style={styles.metaLabel}>Territory:</span>
                <span style={styles.metaValue}>{selectedDistributor?.territory || '-'}</span>
              </div>
            </div>
          </div>

          {/* Right Card: Order Date & Order Number (2 rows matching left card height) */}
          <div style={styles.headerColRight}>
            <div style={styles.orderMetaRow}>
              <div style={styles.orderMetaLabel}>Order Date:</div>
              <div style={styles.orderMetaValue}>{todayDate}</div>
            </div>
            <div style={styles.orderMetaRowLast}>
              <div style={styles.orderMetaLabel}>Order Number:</div>
              <div style={styles.orderMetaValue}>
                {sequenceLoading ? 'Loading sequence...' : orderNumber}
              </div>
            </div>
          </div>
        </div>

        {/* METRICS SUMMARY DISPLAY STRIP */}
        <div style={styles.summaryStrip}>
          <div style={styles.badgeBlack}>
            <span>Order Qty (Box):</span>
            <span style={{ color: '#facc15', fontWeight: 900 }}>{grandTotalQty.toFixed(2)}</span>
          </div>
          <div style={styles.badgeSlate}>
            <span>Approx. Order Amount:</span>
            <span style={{ color: '#34d399', fontWeight: 900 }}>
              ₹ {grandTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 1 })}
            </span>
          </div>
        </div>

        {/* PRIMARY INVENTORY ENTRY GRID */}
        <div style={styles.tableWrapper}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.thStickyRow1}>
                <td colSpan={5} style={{ padding: '8px 12px', borderRight: '1px solid #d1d5db', textAlign: 'left' }}>
                  Products to place order
                </td>
                <td colSpan={SIZES.length} style={{ borderRight: '1px solid #d1d5db' }}>
                  SIZE VARIANT
                </td>
                <td colSpan={2} >
                  Calculated Fields
                </td>
              </tr>
              <tr style={styles.thStickyRow2}>
                <th style={{ padding: '4px', width: '36px', borderRight: '1px solid #d1d5db' }}>Sr. No</th>
                <th style={{ padding: '4px 12px', width: '172px', textAlign: 'left', borderRight: '1px solid #d1d5db' }}>Secondary Category</th>
                <th style={{ padding: '4px 12px', width: '352px', textAlign: 'left', borderRight: '1px solid #d1d5db' }}>Display Category</th>
                <th style={{ padding: '4px 12px', width: '28px', textAlign: 'left', borderRight: '1px solid #d1d5db' }}>Standard Unit</th>
                <th style={{ padding: '4px', width: '64px', borderRight: '1px solid #d1d5db' }}>MRP/PTD <br /> For S size (₹)</th>
                {SIZES.map((s) => (
                  <th key={s} style={{ padding: '4px', width: '28px', backgroundColor: '#DDF3E4', borderRight: '1px solid #d1d5db' }}>
                    {s}
                  </th>
                ))}
                <th style={{ padding: '4px', width: '64px', backgroundColor: '#C8E7D3', color: '#111827', fontSize: '14px', borderRight: '1px solid #d1d5db' }}>Qty</th>
                <th style={{ padding: '4px', width: '96px', backgroundColor: '#C8E7D3', color: '#111827', fontSize: '14px' }}>Amount</th>
              </tr>

              {/* Dynamic Search Filters */}
              <tr style={styles.thStickyRow3}>
                <td style={{ borderRight: '1px solid #e5e7eb' }}></td>
                <td style={{ padding: '4px', borderRight: '1px solid #e5e7eb' }}>
                  <input
                    type="text"
                    placeholder="Filter Secondary..."
                    style={styles.filterInput}
                    disabled={isSaving}
                    value={filters.secondary_category || ''}
                    onChange={(e) => setFilters((p) => ({ ...p, secondary_category: e.target.value }))}
                  />
                </td>
                <td style={{ padding: '4px', borderRight: '1px solid #e5e7eb' }}>
                  <input
                    type="text"
                    placeholder="Filter Display Category..."
                    style={styles.filterInput}
                    disabled={isSaving}
                    value={filters.display_category || ''}
                    onChange={(e) => setFilters((p) => ({ ...p, display_category: e.target.value }))}
                  />
                </td>
                <td style={{ padding: '4px', borderRight: '1px solid #e5e7eb' }}>
                  <input
                    type="text"
                    placeholder="Filter standard_unit..."
                    style={styles.filterInput}
                    disabled={isSaving}
                    value={filters.standard_unit || ''}
                    onChange={(e) => setFilters((p) => ({ ...p, standard_unit: e.target.value }))}
                  />
                </td>
                <td style={{ borderRight: '1px solid #e5e7eb' }}></td>
                <td colSpan={SIZES.length + 2} style={{ backgroundColor: '#f3f4f6' }}></td>
              </tr>
            </thead>
            <tbody>
              {groupedProductsMatrix.length === 0 ? (
                <tr>
                  <td colSpan={SIZES.length + 7} style={{ textAlign: 'center', padding: '32px 0', color: '#9ca3af', fontStyle: 'italic' }}>
                    No items matched the current distributor access context or search filter rules.
                  </td>
                </tr>
              ) : (
                groupedProductsMatrix.map((product) => {
                  const rQty = getRowTotalQty(product);
                  const rAmt = getRowAmount(product);
                  return (
                    <tr key={product.id} style={{ borderBottom: '1px solid #d1d5db', fontWeight: 500 }}>
                      <td style={{ ...styles.tdCell, textAlign: 'center', padding: '10px 0' }}>{product.srNo}</td>
                      <td style={{ ...styles.tdCell }}>{product.secondaryCategory}</td>
                      <td style={{ ...styles.tdCell, color: '#1e3a8a', fontWeight: 600 }}>
                        {product.displayCategory}
                      </td>
                      <td style={{ ...styles.tdCell, textAlign: 'center' }}>{product.standardUnit}</td>
                      <td style={{ ...styles.tdCell, textAlign: 'center', fontFamily: 'monospace', fontWeight: 'bold' }}>
                        {product.mrp?.toFixed(0)}/{product.ptd?.toFixed(2)}
                      </td>
                      {SIZES.map((s) => {
                        const isAllowed = product.allowedSizes?.includes(s);
                        const isActive = product.activeSizes?.includes(s);
                        const targetVariantKey = product.sizeIdMap?.[s];

                        if (!isAllowed || !isActive) {
                          return (
                            <td key={s} style={{ ...styles.tdCell, backgroundColor: 'rgba(243, 244, 246, 0.8)', textAlign: 'center', color: '#9ca3af', userSelect: 'none' }}>
                              {isAllowed && !isActive ? 'NA' : '—'}
                            </td>
                          );
                        }

                        return (
                          <td key={s} style={{ ...styles.tdCell, padding: '2px', backgroundColor: '#ffffff' }}>
                            <input
                              type="text"
                              inputMode="numeric"
                              style={styles.qtyInput}
                              disabled={isSaving}
                              readOnly={isSaving}
                              value={quantities[targetVariantKey] ?? ''}
                              onChange={(e) => {
                                if (isSaving) return;
                                handleQtyChange(targetVariantKey, e.target.value);
                              }}
                            />
                          </td>
                        );
                      })}
                      <td style={{ ...styles.tdCell, textAlign: 'center', fontWeight: 900, fontSize: '14px', backgroundColor: rQty > 0 ? '#d1fae5' : '#f3f4f6', color: rQty > 0 ? '#065f46' : '#9ca3af' }}>
                        {rQty}
                      </td>
                      <td style={{ ...styles.tdCell, textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold', fontSize: '14px', backgroundColor: rAmt > 0 ? '#ecfdf5' : 'rgba(249, 250, 251, 0.4)', color: rAmt > 0 ? '#064e3b' : '#9ca3af' }}>
                        {rAmt > 0 ? `₹${rAmt.toFixed(1)}` : '0.0'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* FIXED ACTION PANEL */}
        <div style={styles.actionPanel}>
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            disabled={isSaving}
            style={{
              ...styles.btnPreview,
              cursor: isSaving ? 'not-allowed' : 'pointer',
              opacity: isSaving ? 0.6 : 1,
            }}
          >
            Preview Order
          </button>
          <button
            type="button"
            onClick={handleSaveOrder}
            disabled={isSaving}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            style={{
              ...styles.btnSave,
              backgroundColor: isSaving
                ? '#9ca3af'
                : isHovered
                  ? '#047857'
                  : styles?.btnSave?.backgroundColor || '#059669',
              cursor: isSaving ? 'not-allowed' : 'pointer',
              opacity: isSaving ? 0.7 : 1,
            }}
          >
            {isSaving ? 'Saving Order...' : 'Save Order'}
          </button>
        </div>
      </div>

      {showSuccessPopup && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '12px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10000,
            minWidth: '320px',
            maxWidth: '460px',
            backgroundColor: '#38b778',
            color: '#ffffff',
            borderRadius: '4px',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.22)',
            overflow: 'hidden',
            pointerEvents: 'none',
          }}
        >
          {/* Top Header Strip */}
          <div
            style={{
              backgroundColor: '#2ea369',
              padding: '6px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '13px',
              fontWeight: 700,
              borderBottom: '1px solid rgba(255, 255, 255, 0.18)',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '16px',
                height: '16px',
                borderRadius: '50%',
                backgroundColor: '#ffffff',
                color: '#2ea369',
                fontSize: '11px',
                fontWeight: 900,
                lineHeight: 1,
              }}
            >
              ✓
            </span>
            <span>Order Confirmation</span>
          </div>

          {/* Main Message Body */}
          <div
            style={{
              padding: '10px 14px',
              fontSize: '14px',
              fontWeight: 500,
              textAlign: 'left',
            }}
          >
            {popupMessage}
          </div>
        </div>
      )}

      {/* REVIEW MODAL */}
      {isPreviewOpen && (() => {
        // Keep only sizes that have > 0 quantity in at least one active order item
        const visibleSizes = SIZES.filter((size) =>
          activeOrderItems.some((product) => {
            const qty = Number(quantities?.[product.sizeIdMap?.[size]] || 0);
            return qty > 0;
          })
        );

        return (
          <div style={styles.modalOverlay}>
            <div style={styles.modalContent}>
              {/* Modal Header */}
              <div style={{ backgroundColor: '#0f172a', color: '#ffffff', padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <h3 style={{ fontSize: '18px', fontWeight: 'bold', margin: 0 }}>Order Review Blueprint</h3>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(false)}
                    disabled={isSaving}
                    style={styles.closeBtn}
                  >
                    ✕
                  </button>
                </div>
              </div>

              {/* Subheader with Qty and Amount summary */}
              <div style={{ backgroundColor: '#1e293b', padding: '10px 16px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px' }}>
                <span style={{ backgroundColor: '#334155', padding: '4px 10px', borderRadius: '4px', color: '#e2e8f0', fontSize: '14px' }}>
                  Order Qty (Box): <strong style={{ color: '#ffffff' }}>{grandTotalQty.toFixed(2)}</strong>
                </span>
                <span style={{ backgroundColor: '#334155', padding: '4px 10px', borderRadius: '4px', color: '#e2e8f0', fontSize: '14px' }}>
                  Approx. Order Amount: <strong style={{ color: '#10b981' }}>₹{Number(grandTotalAmount || 0).toFixed(2)}</strong>
                </span>
              </div>

              {/* Modal Body with Horizontal and Vertical Scroll */}
              <div style={{ padding: '16px', maxHeight: '60vh', overflowY: 'auto', overflowX: 'auto' }}>
                {activeOrderItems.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '48px 0', color: '#9ca3af' }}>Empty shopping matrix cart basket.</div>
                ) : (
                  <table style={{ width: '100%', minWidth: '850px', textAlign: 'left', borderCollapse: 'collapse', border: '1px solid #d1d5db', fontSize: '13px' }}>
                    <thead style={{ fontSize: '16px' }}>
                      <tr style={{ backgroundColor: '#f1f5f9', fontWeight: 'bold', textAlign: 'center' }}>
                        <th style={{ padding: '10px 8px', borderBottom: '1px solid #d1d5db', whiteSpace: 'nowrap' }}>Sr.</th>
                        <th style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid #d1d5db', minWidth: '160px', whiteSpace: 'nowrap' }}>Display Category</th>
                        <th style={{ padding: '10px 8px', borderBottom: '1px solid #d1d5db', whiteSpace: 'nowrap' }}>Standard Unit</th>
                        <th style={{ padding: '10px 8px', borderBottom: '1px solid #d1d5db', whiteSpace: 'nowrap' }}>MRP / PTD <br/> For S size (₹)</th>
                        {visibleSizes.map((s) => (
                          <th key={s} style={{ padding: '10px 8px', borderBottom: '1px solid #d1d5db', whiteSpace: 'nowrap' }}>{s}</th>
                        ))}
                        <th style={{ padding: '10px 8px', borderBottom: '1px solid #d1d5db', whiteSpace: 'nowrap' }}>Qty</th>
                        <th style={{ textAlign: 'right', padding: '10px 12px', borderBottom: '1px solid #d1d5db', whiteSpace: 'nowrap' }}>Amount</th>
                      </tr>
                    </thead>
                    <tbody style={{ fontSize: '16px' }}>
                      {activeOrderItems.map((product, idx) => (
                        <tr key={product.id} style={{ borderBottom: '1px solid #e5e7eb', textAlign: 'center' }}>
                          <td style={{ padding: '10px 8px' }}>{idx + 1}</td>
                          <td style={{ textAlign: 'left', padding: '10px 12px', fontWeight: 600 }}>{product.id}</td>
                          <td style={{ textAlign: 'center', padding: '10px 12px', fontWeight: 600 }}>{product.std_unit}</td>
                          <td style={{ padding: '10px 8px' }}>{product.mrp?.toFixed(0)}/{product.ptd?.toFixed(2)}</td>
                          {visibleSizes.map((s) => (
                            <td key={s} style={{ padding: '10px 8px' }}>{quantities[product.sizeIdMap?.[s]] || 0}</td>
                          ))}
                          <td style={{ fontWeight: 900, padding: '10px 8px' }}>{getRowTotalQty(product)}</td>
                          <td style={{ textAlign: 'right', padding: '10px 12px', fontWeight: 700, whiteSpace: 'nowrap' }}>₹{getRowAmount(product).toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Modal Footer */}
              <div style={{ backgroundColor: '#f9fafb', padding: '12px 16px', borderTop: '1px solid #e5e7eb', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  disabled={isSaving}
                  style={{
                    backgroundColor: '#4b5563',
                    color: '#ffffff',
                    padding: '8px 16px',
                    borderRadius: '4px',
                    border: 'none',
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    opacity: isSaving ? 0.6 : 1,
                  }}
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={handleSaveOrder}
                  disabled={isSaving}
                  onMouseEnter={() => setIsHovered(true)}
                  onMouseLeave={() => setIsHovered(false)}
                  style={{
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    padding: '8px 16px',
                    borderRadius: '4px',
                    border: 'none',
                    ...styles?.btnSave,
                    backgroundColor: isSaving
                      ? '#9ca3af'
                      : isHovered
                        ? '#047857'
                        : styles?.btnSave?.backgroundColor || '#059669',
                    cursor: isSaving ? 'not-allowed' : 'pointer',
                    opacity: isSaving ? 0.7 : 1,
                  }}
                >
                  {isSaving ? 'Saving Order...' : 'Save Order'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* FULL-SCREEN PROCESSING LOCK OVERLAY */}
      {isSaving && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-live="assertive"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            cursor: 'not-allowed',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
          }}
        >
          <style>{`
            @keyframes dotPulse {
              0%, 80%, 100% {
                transform: scale(0.75);
                opacity: 0.6;
              }
              40% {
                transform: scale(1.25);
                opacity: 1;
              }
            }
            .saving-dot {
              width: 10px;
              height: 10px;
              border-radius: 50%;
              display: inline-block;
              animation: dotPulse 1.2s infinite ease-in-out;
            }
          `}</style>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="saving-dot" style={{ backgroundColor: '#f59e0b', animationDelay: '0s' }} />
            <span className="saving-dot" style={{ backgroundColor: '#eab308', animationDelay: '0.15s' }} />
            <span className="saving-dot" style={{ backgroundColor: '#3b82f6', animationDelay: '0.3s' }} />
            <span className="saving-dot" style={{ backgroundColor: '#2563eb', animationDelay: '0.45s' }} />
          </div>

          <div style={{ color: '#ffffff', fontSize: '13px', fontWeight: 500, letterSpacing: '0.2px' }}>
            Processing order...
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  outerWrapper: {
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
    minWidth: 0,
    minHeight: 0,
    backgroundColor: '#f3f4f6',
    borderRadius: '8px',
    padding: '10px',
    boxSizing: 'border-box',
  },
  cardContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
    width: '100%',
    height: 'calc(100vh - 5px)', // keeps action buttons visible inside the viewport
    minHeight: '520px',
    minWidth: 0,
    backgroundColor: '#ffffff',
    borderRadius: '8px',
    padding: '1px',
    border: '1px solid #e5e7eb',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.06)',
    boxSizing: 'border-box',
  },
  headerGrid: {
    display: 'grid',
    gridTemplateColumns: 'minmax(420px, 1.35fr) minmax(280px, 1fr)',
    gap: '12px',
    alignItems: 'stretch',
  },
  headerColLeft: {
    display: 'grid',
    gridTemplateRows: '1fr 1fr',
    backgroundColor: '#ffffff',
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    overflow: 'hidden',
  },
  distributorRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '6px 12px',
    borderBottom: '1px solid #d1d5db',
    backgroundColor: '#f9fafb',
  },
  distributorLabel: {
    fontWeight: 800,
    fontSize: '14px',
    color: '#111827',
    whiteSpace: 'nowrap',
  },
  headerColRight: {
    display: 'grid',
    gridTemplateRows: '1fr 1fr',
    backgroundColor: '#F9E2CE',
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    overflow: 'hidden',
  },
  orderMetaRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    alignItems: 'center',
    textAlign: 'center',
    fontSize: '16px',
    borderBottom: '1px solid #9ca3af',
  },
  orderMetaRowLast: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    alignItems: 'center',
    textAlign: 'center',
    fontSize: '16px',
  },
  orderMetaLabel: {
    padding: '3px 10px',
    fontWeight: 600,
    color: '#111827',
    borderRight: '1px solid #9ca3af',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxSizing: 'border-box',
  },
  orderMetaValue: {
    padding: '3px 10px',
    fontWeight: 700,
    color: '#111827',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
  },
  distributorSelect: {
    flex: 1,
    minWidth: 0,
    padding: '5px 8px',
    borderRadius: '4px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    fontSize: '14px',
    fontWeight: 600,
    color: '#111827',
    outline: 'none',
  },
  metaInnerGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(12, 1fr)',
    rowGap: '8px',
    fontWeight: '600',
    fontSize: '18px',
    marginTop: '8px'
  },

  metaSingleRow: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    alignItems: 'center',
    fontSize: '13.5px',
    backgroundColor: '#ffffff',
  },
  metaPair: {
    display: 'flex',
    alignItems: 'center',
    gap: '3px',
    padding: '6px 12px',
    height: '100%',
    borderRight: '1px solid #d1d5db',
    overflow: 'hidden',
    boxSizing: 'border-box',
  },
  metaPairLast: {
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    padding: '6px 12px',
    height: '100%',
    overflow: 'hidden',
    boxSizing: 'border-box',
  },
  metaLabel: {
    fontWeight: 700,
    color: '#1f2937',
    whiteSpace: 'nowrap',
  },
  metaValue: {
    color: '#111827',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },

  metaCellBorder: {
    borderTop: '1px solid #9ca3af',
    borderBottom: '1px solid #9ca3af'
  },
  summaryStrip: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: '10px',
    padding: '3px 12px',
    backgroundColor: '#fef9c3',
    borderRadius: '6px',
    border: '1px solid #fde047',
  },
  badgeBlack: {
    backgroundColor: '#000000',
    color: '#ffffff',
    padding: '6px 16px',
    borderRadius: '4px',
    fontWeight: 'bold',
    fontSize: '14px',
    display: 'flex',
    gap: '8px'
  },
  badgeSlate: {
    backgroundColor: '#0f172a',
    color: '#ffffff',
    padding: '6px 16px',
    borderRadius: '4px',
    fontWeight: 'bold',
    fontSize: '14px',
    display: 'flex',
    gap: '8px'
  },
  tableWrapper: {
    flex: 1,
    minHeight: 0,
    overflow: 'auto',
    backgroundColor: '#ffffff'
  },
  table: {
    width: '100%',
    textAlign: 'left',
    borderCollapse: 'collapse'
  },
  thStickyRow1: {
    position: 'sticky',
    top: 0,
    zIndex: 10,
    backgroundColor: '#A4D5B7',
    borderBottom: '1px solid #9ca3af',
    fontWeight: 'bold',
    fontSize: '14px',
    color: '#1f2937',
    textAlign: 'center'
  },
  thStickyRow2: {
    position: 'sticky',
    top: '35px',
    zIndex: 10,
    backgroundColor: '#C8E7D3',
    fontSize: '12px',
    fontWeight: 'bold',
    textAlign: 'center'
  },
  thStickyRow3: {
    position: 'sticky',
    top: '63px',
    zIndex: 10,
    backgroundColor: '#f9fafb',
    borderBottom: '1px solid #d1d5db'
  },
  filterInput: {
    width: '100%',
    fontSize: '12px',
    padding: '4px',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
    backgroundColor: '#ffffff',
    boxSizing: 'border-box'
  },
  tdCell: {
    borderBottom: '1px solid #d1d5db',
    borderRight: '1px solid #d1d5db',
    fontSize: '12.5px',
    padding: '6px 10px'
  },
  qtyInput: {
    width: '100%',
    textAlign: 'center',
    padding: '4px 0',
    fontWeight: 'bold',
    color: '#111827',
    backgroundColor: 'transparent',
    border: 'none',
    outline: 'none'
  },
  actionPanel: {
    flexShrink: 0,
    backgroundColor: '#f3f4f6',
    padding: '12px 24px',
    borderTop: '2px solid #d1d5db',
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '12px'
  },
  btnPreview: {
    backgroundColor: '#334155',
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: '14px',
    padding: '8px 16px',
    borderRadius: '4px',
    border: 'none',
    cursor: 'pointer'
  },
  btnSave: {
    backgroundColor: '#059669',
    color: '#ffffff',
    fontWeight: 'bold',
    fontSize: '14px',
    padding: '8px 16px',
    borderRadius: '4px',
    border: 'none',
    cursor: 'pointer'
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: '8px',
    width: '90vw',
    maxWidth: '1100px',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
    overflow: 'hidden'
  },
  closeBtn: {
    backgroundColor: 'transparent',
    color: '#ffffff',
    border: 'none',
    fontSize: '18px',
    cursor: 'pointer'
  }
};