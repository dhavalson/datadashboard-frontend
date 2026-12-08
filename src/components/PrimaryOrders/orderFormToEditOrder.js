
import React, { useState, useEffect, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import * as XLSX from 'xlsx';
import api from '../../api';

const cleanCategoryToken = (val) =>
  String(val ?? '')
    .replace(/[{}[\]"]/g, '')
    .trim()
    .toLowerCase();

const parseCategoryTokens = (rawValue) => {
  if (rawValue == null) return [];

  if (Array.isArray(rawValue)) {
    return rawValue.flatMap((entry) => parseCategoryTokens(entry));
  }

  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) return [];

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        return parseCategoryTokens(parsed);
      } catch {
        // Fall through to delimiter split
      }
    }

    return trimmed
      .replace(/^\{|\}$/g, '')
      .split(/[,|/]+/)
      .map(cleanCategoryToken)
      .filter(Boolean);
  }

  const single = cleanCategoryToken(rawValue);
  return single ? [single] : [];
};

export default function OrderFormToEditOrder({
  INITIAL_PRODUCTS = [],
  DISTRIBUTORS = [],
  SIZES = ['S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', 'One Size'],
  initialOrderData = null,
  onSaveComplete,
  orderNo,
}) {
  const [selectedDistributor, setSelectedDistributor] = useState(null);
  const [orderRows, setOrderRows] = useState([]);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderError, setOrderError] = useState(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [quantities, setQuantities] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [popupMessage, setPopupMessage] = useState('Order updated successfully');
  const [filters, setFilters] = useState({
    secondary_category: '',
    display_category: '',
    standard_unit: '',
  });
  const { user } = useSelector((state) => state.auth || {});

  const activeOrderNo = orderNo || initialOrderData?.order_no || '';

  // Auto-dismiss success toast after 2.5s
  useEffect(() => {
    if (!showSuccessPopup) return;
    const timer = setTimeout(() => setShowSuccessPopup(false), 2500);
    return () => clearTimeout(timer);
  }, [showSuccessPopup]);

  // Fetch order line items by order_no
  useEffect(() => {
    if (!activeOrderNo) return;

    let isCancelled = false;
    const fetchOrderDetails = async () => {
      setOrderLoading(true);
      setOrderError(null);
      try {
        const res = await api.get(
          `/primaryorders/primaryorders/details/${encodeURIComponent(activeOrderNo)}`,
          { withCredentials: true }
        );
        if (!isCancelled) {
          const rows = Array.isArray(res.data?.items)
            ? res.data.items
            : Array.isArray(res.data?.data)
              ? res.data.data
              : [];
          setOrderRows(rows);
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Fetch Order Details Error:', err.response?.status, err.response?.data || err.message);
          setOrderError(
            err.response?.data?.message ||
            `Failed to load order details (${err.response?.status || 'Error'}).`
          );
        }
      } finally {
        if (!isCancelled) setOrderLoading(false);
      }
    };

    fetchOrderDetails();
    return () => {
      isCancelled = true;
    };
  }, [activeOrderNo]);

  // Populate distributor and quantities from fetched order rows
  useEffect(() => {
    const productsArray = Array.isArray(INITIAL_PRODUCTS)
      ? INITIAL_PRODUCTS
      : INITIAL_PRODUCTS?.data || [];

    const baseQty = {};
    productsArray.forEach((p) => {
      const key = p.product_code || p.id;
      if (key) baseQty[key] = '';
    });

    if (orderRows.length > 0) {
      const firstRow = orderRows[0];
      const matchedDist = DISTRIBUTORS.find(
        (d) =>
          (firstRow.distributor_code &&
            String(d.distributor_code || d.code).trim().toLowerCase() ===
            String(firstRow.distributor_code).trim().toLowerCase()) ||
          (firstRow.distributor_name &&
            String(d.distributor_name || d.name).trim().toLowerCase() ===
            String(firstRow.distributor_name).trim().toLowerCase())
      );

      setSelectedDistributor(
        matchedDist || {
          distributor_code: firstRow.distributor_code || initialOrderData?.distributor_code || '',
          distributor_name: firstRow.distributor_name || initialOrderData?.distributor_name || '',
          gst_no: firstRow.gst_no || initialOrderData?.gst_no || '',
          territory: firstRow.territory || initialOrderData?.territory || '',
          allowed_category: [],
        }
      );

      orderRows.forEach((row) => {
        if (row.product_code) {
          baseQty[row.product_code] = Number(row.qty) || '';
        }
      });
    } else if (initialOrderData?.distributor_name || initialOrderData?.distributor_code) {
      const matchedDist = DISTRIBUTORS.find(
        (d) =>
          (initialOrderData.distributor_code &&
            String(d.distributor_code || d.code).trim().toLowerCase() ===
            String(initialOrderData.distributor_code).trim().toLowerCase()) ||
          (initialOrderData.distributor_name &&
            String(d.distributor_name || d.name).trim().toLowerCase() ===
            String(initialOrderData.distributor_name).trim().toLowerCase())
      );

      setSelectedDistributor(
        matchedDist || {
          distributor_code: initialOrderData.distributor_code || '',
          distributor_name: initialOrderData.distributor_name || '',
          gst_no: initialOrderData.gst_no || '',
          territory: initialOrderData.territory || '',
          // allowed_category: [],
        }
      );
    }

    setQuantities(baseQty);
  }, [orderRows, INITIAL_PRODUCTS, DISTRIBUTORS, initialOrderData]);

  // Reset filters when distributor changes
  useEffect(() => {
    setFilters({ secondary_category: '', display_category: '', standard_unit: '' });
  }, [selectedDistributor]);

  // const buildMatrix = (applyFilters = false) => {
  //   if (!selectedDistributor) return [];

  //   const allowedRaw = selectedDistributor?.allowed_category || [];
  //   const allowedGroups = (
  //     Array.isArray(allowedRaw) ? allowedRaw : String(allowedRaw).split(',')
  //   )
  //     .map((c) => String(c).trim().toLowerCase())
  //     .filter(Boolean);

  //   const productsArray = Array.isArray(INITIAL_PRODUCTS)
  //     ? INITIAL_PRODUCTS
  //     : INITIAL_PRODUCTS?.data || [];

  //   const filteredRows = productsArray.filter((product) => {
  //     const primaryCat = String(product?.primary_category || '').trim().toLowerCase();
  //     const passesCategory =
  //       allowedGroups.length === 0 || allowedGroups.includes(primaryCat);

  //     if (!applyFilters) return passesCategory;

  //     const matchesSec = String(product?.secondary_category || '')
  //       .toLowerCase()
  //       .includes(filters.secondary_category.toLowerCase());
  //     const matchesDisp = String(product?.display_category || '')
  //       .toLowerCase()
  //       .includes(filters.display_category.toLowerCase());
  //     const matchesUnit = String(product?.standard_unit || '')
  //       .toLowerCase()
  //       .includes(filters.standard_unit.toLowerCase());

  //     return passesCategory && matchesSec && matchesDisp && matchesUnit;
  //   });

  //   const map = {};
  //   filteredRows.forEach((row) => {
  //     const key = row.display_category || row.product_name;
  //     if (!map[key]) {
  //       map[key] = {
  //         id: key,
  //         srNo: Object.keys(map).length + 1,
  //         secondaryCategory: row.secondary_category || '',
  //         displayCategory: row.display_category || '',
  //         standardUnit: row.standard_unit || '',
  //         std_unit: row.standard_unit || '',
  //         ptd: Number(row.ptd) || 0,
  //         mrp: Number(row.mrp) || 0,
  //         ptr: Number(row.ptr) || Number(row.ptd) || 0,
  //         gst: Number(row.gst) || 0,
  //         conversion_factor: Number(row.standard_unit_conversion_factor || row.conversion_factor) || 5,
  //         sizeIdMap: {},
  //         allowedSizes: [],
  //         activeSizes: [],
  //       };
  //     }

  //     const size = (row.variant || '').trim();
  //     const variantKey = row.product_code || row.id;
  //     if (size && variantKey) {
  //       map[key].sizeIdMap[size] = variantKey;
  //       if (!map[key].allowedSizes.includes(size)) map[key].allowedSizes.push(size);
  //       if (row.status === 'Active' && !map[key].activeSizes.includes(size)) {
  //         map[key].activeSizes.push(size);
  //       }
  //     }
  //   });

  //   return Object.values(map);
  // };

  // const unfilteredProductsMatrix = useMemo(
  //   () => buildMatrix(false),
  //   [INITIAL_PRODUCTS, selectedDistributor]
  // );

  // const groupedProductsMatrix = useMemo(
  //   () => buildMatrix(true),
  //   [INITIAL_PRODUCTS, selectedDistributor, filters]
  // );
const buildMatrix = (applyFilters = false) => {
  if (!selectedDistributor) return [];

  const allowedGroups = parseCategoryTokens(selectedDistributor?.allowed_category);
  if (allowedGroups.length === 0) return [];

  const allowedSet = new Set(allowedGroups);
  const productsArray = Array.isArray(INITIAL_PRODUCTS)
    ? INITIAL_PRODUCTS
    : INITIAL_PRODUCTS?.data || [];

  const filteredRows = productsArray.filter((product) => {
    const isActive =
      String(product?.status ?? '').trim().toLowerCase() === 'active';
    if (!isActive) return false;

    const prodCategories = parseCategoryTokens(product?.distributor_allowed_category);
    const passesCategory = prodCategories.some((cat) => allowedSet.has(cat));
    if (!passesCategory) return false;

    if (!applyFilters) return true;

    const matchesSec = String(product?.secondary_category || '')
      .toLowerCase()
      .includes(filters.secondary_category.toLowerCase());
    const matchesDisp = String(product?.display_category || '')
      .toLowerCase()
      .includes(filters.display_category.toLowerCase());
    const matchesUnit = String(product?.standard_unit || '')
      .toLowerCase()
      .includes(filters.standard_unit.toLowerCase());

    return matchesSec && matchesDisp && matchesUnit;
  });

  const map = {};
  filteredRows.forEach((row) => {
    const key = row.display_category || row.product_name;
    if (!key) return;

    if (!map[key]) {
      map[key] = {
        id: key,
        srNo: Object.keys(map).length + 1,
        secondaryCategory: row.secondary_category || '',
        displayCategory: row.display_category || '',
        standardUnit: row.standard_unit || '',
        std_unit: row.standard_unit || '',
        ptd: Number(row.ptd) || 0,
        mrp: Number(row.mrp) || 0,
        ptr: Number(row.ptr) || Number(row.ptd) || 0,
        gst: Number(row.gst) || 0,
        conversion_factor:
          Number(row.standard_unit_conversion_factor || row.conversion_factor) || 5,
        sizeIdMap: {},
        allowedSizes: [],
        activeSizes: [],
      };
    }

    const size = (row.variant || '').trim();
    const variantKey = row.product_code || row.id;
    if (size && variantKey) {
      map[key].sizeIdMap[size] = variantKey;
      if (!map[key].allowedSizes.includes(size)) map[key].allowedSizes.push(size);
      if (
        String(row.status || '').trim().toLowerCase() === 'active' &&
        !map[key].activeSizes.includes(size)
      ) {
        map[key].activeSizes.push(size);
      }
    }
  });

  return Object.values(map);
};

const unfilteredProductsMatrix = useMemo(
  () => buildMatrix(false),
  [INITIAL_PRODUCTS, selectedDistributor]
);

const groupedProductsMatrix = useMemo(
  () => buildMatrix(true),
  [INITIAL_PRODUCTS, selectedDistributor, filters]
);

  const todayDate = useMemo(() => {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }, []);

  const handleQtyChange = (variantKey, value) => {
    setQuantities((prev) => ({
      ...prev,
      [variantKey]: value === '' ? '' : Math.max(0, parseInt(value, 10) || 0),
    }));
  };

  const getRowTotalQty = (product) =>
    SIZES.reduce((sum, s) => sum + (Number(quantities[product.sizeIdMap?.[s]]) || 0), 0);

  const getRowAmount = (product) => Number(product.ptd || 0) * getRowTotalQty(product);

  const grandTotalQty = useMemo(() => {
    return unfilteredProductsMatrix.reduce((sum, product) => {
      const cf = Number(product.conversion_factor) || 1;
      const unit = String(product.standardUnit || '').trim().toLowerCase();
      const rowQty = getRowTotalQty(product);
      if (unit === 'pcs' || unit === 'piece') {
        return sum + (cf > 0 ? rowQty / cf : rowQty);
      }
      return sum + rowQty;
    }, 0);
  }, [quantities, unfilteredProductsMatrix, SIZES]);

  const grandTotalAmount = useMemo(() => {
    return unfilteredProductsMatrix.reduce(
      (sum, product) => sum + Number(product.ptd || 0) * getRowTotalQty(product),
      0
    );
  }, [quantities, unfilteredProductsMatrix, SIZES]);

  const activeOrderItems = useMemo(
    () => unfilteredProductsMatrix.filter((p) => getRowTotalQty(p) > 0),
    [quantities, unfilteredProductsMatrix]
  );

  const generatePayloadDataStructure = () => {
    const now = new Date();
    const formattedDate = now.toISOString().split('T')[0];
    const formattedTime = now.toTimeString().split(' ')[0];
    const items = [];

    activeOrderItems.forEach((product) => {
      SIZES.forEach((size) => {
        const variantKey = product.sizeIdMap?.[size];
        const qtyValue = Number(quantities[variantKey]) || 0;
        if (qtyValue > 0) {
          const cf = Number(product.conversion_factor) || 5;
          const isBox = String(product.standardUnit || product.std_unit).toLowerCase() === 'box';
          const qtyPcs = isBox ? qtyValue * cf : qtyValue;
          const qtyBoxes = isBox ? qtyValue : qtyValue / cf;
          const ptd = Number(product.ptd) || 0;
          const taxableValue = Number((ptd * qtyValue).toFixed(2));
          const gst = Number(product.gst) || 0;
          const taxValue = Number(((gst / 100) * taxableValue).toFixed(2));
          const totalValue = Number((taxableValue + taxValue).toFixed(2));

          items.push({
            user:user?.name,
            order_no: activeOrderNo,
            order_date: formattedDate,
            order_time: formattedTime,
            distributor_code:
              selectedDistributor?.distributor_code || selectedDistributor?.code || '',
            distributor_name:
              selectedDistributor?.distributor_name || selectedDistributor?.name || '',
            product_code: variantKey,
            display_category: product.displayCategory,
            qty: qtyValue,
            std_unit: product.standardUnit || product.std_unit,
            qty_pcs: qtyPcs,
            qty_boxes: qtyBoxes,
            std_unit_conversion_factor: cf,
            mrp: Number(product.mrp) || 0,
            ptd,
            ptr: Number(product.ptr) || ptd,
            taxable_value: taxableValue,
            gst,
            tax_value: taxValue,
            total_value: totalValue,
          });
        }
      });
    });

    return {
      orderNo: activeOrderNo,
      orderDate: formattedDate,
      orderTime: formattedTime,
      distributor:
        selectedDistributor?.distributor_name || selectedDistributor?.name || '',
      distributorCode:
        selectedDistributor?.distributor_code || selectedDistributor?.code || '',
      territory: selectedDistributor?.territory || '',
      totalQty: grandTotalQty,
      taxableValue: grandTotalAmount,
      items,
    };
  };

  const runExcelExportEngine = (payload) => {
    if (typeof XLSX === 'undefined') return;
    const workbook = XLSX.utils.book_new();
    const exportRows = payload.items.map((item) => ({
      'Order No': item.order_no,
      'Order Date': item.order_date,
      'Order Time': item.order_time,
      'Distributor Code': item.distributor_code,
      'Distributor Name': item.distributor_name,
      'Standard Unit': item.std_unit,
      'Product Code': item.product_code,
      'Qty (Boxes)': item.qty_boxes,
      'Qty (Pcs)': item.qty_pcs,
      MRP: item.mrp,
      PTD: item.ptd,
      'Taxable Value': item.taxable_value,
      Tax: item.tax_value,
      'Total Value': item.total_value,
    }));
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(exportRows),
      'Primary Orders'
    );
    const safeName = `${payload.orderNo.replace(/\//g, '-')}_${(
      payload.distributor || 'Order'
    )
      .replace(/[^a-z0-9]/gi, '_')
      .toLowerCase()}.xlsx`;
    XLSX.writeFile(workbook, safeName);
  };

  const handleSaveOrder = async () => {
    const payload = generatePayloadDataStructure();
    if (!payload.items.length) {
      alert('Cannot save an empty order!');
      return;
    }
    const orderNoToEdit = orderNo;
    setIsSaving(true);
    try {
      // const response = await api.put(
      //   `/primaryorders/primaryorders/details/${orderNoToEdit}`,
      //   payload.items,
      //   { withCredentials: true }
      // );
      const response = await api.put(
        '/primaryorders/primaryorders/details/update',
        {
          order_no: activeOrderNo,
          items: payload.items,
        },
        { withCredentials: true }
      );

      if (response.data?.success) {
        runExcelExportEngine(payload);
        setPopupMessage('Order updated successfully');
        setShowSuccessPopup(true);
        setIsPreviewOpen(false);
        if (onSaveComplete) onSaveComplete();
      }
    } catch (error) {
      alert(
        'Error saving order: ' +
        (error.response?.data?.error || error.response?.data?.message || error.message)
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (orderLoading) {
    return <div style={{ padding: '24px', textAlign: 'center' }}>Loading order details...</div>;
  }

  if (orderError) {
    return (
      <div style={{ padding: '24px', color: '#dc2626', textAlign: 'center' }}>
        {orderError}
      </div>
    );
  }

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
                <option value="" disabled></option>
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

          <div style={styles.headerColRight}>
            <div style={styles.orderMetaRow}>
              <div style={styles.orderMetaLabel}>Order Date:</div>
              <div style={styles.orderMetaValue}>{todayDate}</div>
            </div>
            <div style={styles.orderMetaRowLast}>
              <div style={styles.orderMetaLabel}>Order Number:</div>
              <div style={styles.orderMetaValue}>{activeOrderNo || '-'}</div>
            </div>
          </div>
        </div>

        {/* SUMMARY */}
        <div style={styles.summaryStrip}>
          <div style={styles.badgeBlack}>
            <span>Order Qty (Box):</span>
            <span style={{ color: '#facc15', fontWeight: 900 }}>{grandTotalQty.toFixed(2)}</span>
          </div>
          <div style={styles.badgeSlate}>
            <span>Order Amount:</span>
            <span style={{ color: '#34d399', fontWeight: 900 }}>
              ₹ {grandTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 1 })}
            </span>
          </div>
        </div>

        {/* MATRIX TABLE */}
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
                <td colSpan={2}>Calculated Fields</td>
              </tr>
              <tr style={styles.thStickyRow2}>
                <th style={{ padding: '4px', width: '36px', borderRight: '1px solid #d1d5db' }}>Sr. No</th>
                <th style={{ padding: '4px 12px', width: '172px', textAlign: 'left', borderRight: '1px solid #d1d5db' }}>Secondary Category</th>
                <th style={{ padding: '4px 12px', width: '352px', textAlign: 'left', borderRight: '1px solid #d1d5db' }}>Display Category</th>
                <th style={{ padding: '4px 12px', width: '28px', textAlign: 'left', borderRight: '1px solid #d1d5db' }}>Standard Unit</th>
                <th style={{ padding: '4px', width: '64px', borderRight: '1px solid #d1d5db' }}>MRP/PTD (₹)</th>
                {SIZES.map((s) => (
                  <th key={s} style={{ padding: '4px', width: '28px', backgroundColor: '#DDF3E4', borderRight: '1px solid #d1d5db' }}>
                    {s}
                  </th>
                ))}
                <th style={{ padding: '4px', width: '64px', backgroundColor: '#C8E7D3', borderRight: '1px solid #d1d5db' }}>Qty</th>
                <th style={{ padding: '4px', width: '96px', backgroundColor: '#C8E7D3' }}>Amount</th>
              </tr>
              <tr style={styles.thStickyRow3}>
                <td style={{ borderRight: '1px solid #e5e7eb' }} />
                <td style={{ padding: '4px', borderRight: '1px solid #e5e7eb' }}>
                  <input
                    type="text"
                    placeholder="Filter Secondary..."
                    style={styles.filterInput}
                    disabled={isSaving}
                    value={filters.secondary_category}
                    onChange={(e) => setFilters((p) => ({ ...p, secondary_category: e.target.value }))}
                  />
                </td>
                <td style={{ padding: '4px', borderRight: '1px solid #e5e7eb' }}>
                  <input
                    type="text"
                    placeholder="Filter Display Category..."
                    style={styles.filterInput}
                    disabled={isSaving}
                    value={filters.display_category}
                    onChange={(e) => setFilters((p) => ({ ...p, display_category: e.target.value }))}
                  />
                </td>
                <td style={{ padding: '4px', borderRight: '1px solid #e5e7eb' }}>
                  <input
                    type="text"
                    placeholder="Filter standard_unit..."
                    style={styles.filterInput}
                    disabled={isSaving}
                    value={filters.standard_unit}
                    onChange={(e) => setFilters((p) => ({ ...p, standard_unit: e.target.value }))}
                  />
                </td>
                <td style={{ borderRight: '1px solid #e5e7eb' }} />
                <td colSpan={SIZES.length + 2} style={{ backgroundColor: '#f3f4f6' }} />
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
                      <td style={styles.tdCell}>{product.secondaryCategory}</td>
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
                        const variantKey = product.sizeIdMap?.[s];

                        if (!isAllowed || !isActive) {
                          return (
                            <td key={s} style={{ ...styles.tdCell, backgroundColor: '#f3f4f6', textAlign: 'center', color: '#9ca3af' }}>
                              {isAllowed && !isActive ? 'NA' : '—'}
                            </td>
                          );
                        }

                        return (
                          <td key={s} style={{ ...styles.tdCell, padding: '2px' }}>
                            <input
                              type="text"
                              inputMode="numeric"
                              style={styles.qtyInput}
                              disabled={isSaving}
                              readOnly={isSaving}
                              value={quantities[variantKey] ?? ''}
                              onChange={(e) => handleQtyChange(variantKey, e.target.value)}
                            />
                          </td>
                        );
                      })}
                      <td style={{ ...styles.tdCell, textAlign: 'center', fontWeight: 900, backgroundColor: rQty > 0 ? '#d1fae5' : '#f3f4f6' }}>
                        {rQty}
                      </td>
                      <td style={{ ...styles.tdCell, textAlign: 'right', fontFamily: 'monospace', fontWeight: 'bold' }}>
                        {rAmt > 0 ? `₹${rAmt.toFixed(1)}` : '0.0'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ACTIONS */}
        <div style={styles.actionPanel}>
          <button
            type="button"
            onClick={() => setIsPreviewOpen(true)}
            disabled={isSaving}
            style={styles.btnPreview}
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

      {/* PREVIEW MODAL */}
      {isPreviewOpen && (
        <div style={styles.modalOverlay}>
          <div style={styles.modalContent}>
            <div style={{ backgroundColor: '#0f172a', color: '#ffffff', padding: '16px', display: 'flex', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0 }}>Order Review ({activeOrderNo})</h3>
              <button type="button" onClick={() => setIsPreviewOpen(false)} style={styles.closeBtn}>✕</button>
            </div>
            <div style={{ padding: '16px', maxHeight: '60vh', overflow: 'auto' }}>
              {activeOrderItems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '32px', color: '#9ca3af' }}>No items with quantity.</div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f1f5f9' }}>
                      <th style={{ padding: '8px' }}>Sr.</th>
                      <th style={{ padding: '8px', textAlign: 'left' }}>Display Category</th>
                      <th style={{ padding: '8px' }}>Unit</th>
                      <th style={{ padding: '8px' }}>PTD</th>
                      {SIZES.map((s) => <th key={s} style={{ padding: '8px' }}>{s}</th>)}
                      <th style={{ padding: '8px' }}>Total</th>
                      <th style={{ padding: '8px', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeOrderItems.map((p, i) => (
                      <tr key={p.id} style={{ borderBottom: '1px solid #e5e7eb', textAlign: 'center' }}>
                        <td style={{ padding: '8px' }}>{i + 1}</td>
                        <td style={{ padding: '8px', textAlign: 'left', fontWeight: 600 }}>{p.displayCategory}</td>
                        <td style={{ padding: '8px' }}>{p.standardUnit}</td>
                        <td style={{ padding: '8px' }}>{p.ptd?.toFixed(2)}</td>
                        {SIZES.map((s) => <td key={s} style={{ padding: '8px' }}>{quantities[p.sizeIdMap?.[s]] || 0}</td>)}
                        <td style={{ padding: '8px', fontWeight: 900 }}>{getRowTotalQty(p)}</td>
                        <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>₹{getRowAmount(p).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div style={{ backgroundColor: '#f9fafb', padding: '12px 16px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setIsPreviewOpen(false)} style={{ padding: '8px 16px' }}>Back</button>
              <button type="button" onClick={handleSaveOrder} disabled={isSaving} style={{ backgroundColor: '#059669', color: '#fff', padding: '8px 16px', border: 'none', borderRadius: '4px' }}>
                {isSaving ? 'Saving Order...' : 'Save Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AUTO-DISMISSING TOAST */}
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
            backgroundColor: '#38b778',
            color: '#ffffff',
            padding: '10px 18px',
            borderRadius: '4px',
            boxShadow: '0 6px 18px rgba(0, 0, 0, 0.22)',
            fontWeight: 600,
            pointerEvents: 'none',
          }}
        >
          {popupMessage}
        </div>
      )}

      {/* SAVING LOCK OVERLAY */}
      {isSaving && (
        <div
          role="alertdialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 0, 0, 0.45)',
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
              0%, 80%, 100% { transform: scale(0.75); opacity: 0.6; }
              40% { transform: scale(1.25); opacity: 1; }
            }
            .saving-dot {
              width: 10px;
              height: 10px;
              border-radius: 50%;
              display: inline-block;
              animation: dotPulse 1.2s infinite ease-in-out;
            }
          `}</style>
          <div style={{ display: 'flex', gap: '8px' }}>
            <span className="saving-dot" style={{ backgroundColor: '#f59e0b', animationDelay: '0s' }} />
            <span className="saving-dot" style={{ backgroundColor: '#eab308', animationDelay: '0.15s' }} />
            <span className="saving-dot" style={{ backgroundColor: '#3b82f6', animationDelay: '0.3s' }} />
            <span className="saving-dot" style={{ backgroundColor: '#2563eb', animationDelay: '0.45s' }} />
          </div>
          <div style={{ color: '#ffffff', fontSize: '13px', fontWeight: 500 }}>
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
    backgroundColor: '#f3f4f6',
    borderRadius: '8px',
    padding: '3px',
    boxSizing: 'border-box',
  },
  cardContainer: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
    width: '100%',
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
    gap: '6px',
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
    padding: '8px 10px',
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
    padding: '8px 10px',
    fontWeight: 700,
    color: '#111827',
    height: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
  },
  summaryStrip: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: '10px',
    padding: '8px 12px',
    backgroundColor: '#fef9c3',
    borderRadius: '6px',
    border: '1px solid #fde047',
  },
  badgeBlack: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#111827',
    color: '#ffffff',
    padding: '6px 12px',
    borderRadius: '5px',
    fontSize: '13px',
    fontWeight: 600,
  },
  badgeSlate: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    backgroundColor: '#1e293b',
    color: '#ffffff',
    padding: '6px 12px',
    borderRadius: '5px',
    fontSize: '13px',
    fontWeight: 600,
  },
  tableWrapper: {
    width: '100%',
    maxHeight: '58vh',
    overflowX: 'auto',
    overflowY: 'auto',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
  },
  table: {
    width: '100%',
    minWidth: '960px',
    borderCollapse: 'collapse',
    fontSize: '13px',
  },
  thStickyRow1: {
    position: 'sticky',
    top: 0,
    zIndex: 3,
    backgroundColor: '#9cd3b5',
    color: '#111827',
    fontWeight: 700,
    textAlign: 'center',
  },
  thStickyRow2: {
    position: 'sticky',
    top: '33px',
    zIndex: 3,
    backgroundColor: '#e6f4ea',
    color: '#111827',
    fontWeight: 700,
    fontSize: '12px',
  },
  thStickyRow3: {
    position: 'sticky',
    top: '63px',
    zIndex: 2,
    backgroundColor: '#f9fafb',
  },
  filterInput: {
    width: '100%',
    padding: '5px 7px',
    fontSize: '12px',
    border: '1px solid #d1d5db',
    borderRadius: '4px',
    backgroundColor: '#ffffff',
    color: '#111827',
    boxSizing: 'border-box',
  },
  tdCell: {
    padding: '6px 8px',
    borderRight: '1px solid #e5e7eb',
    fontSize: '12.5px',
    verticalAlign: 'middle',
  },
  qtyInput: {
    width: '100%',
    minWidth: '34px',
    padding: '4px 3px',
    textAlign: 'center',
    fontSize: '12.5px',
    fontWeight: 600,
    border: '1px solid #cbd5e1',
    borderRadius: '3px',
    backgroundColor: '#ffffff',
    color: '#111827',
    boxSizing: 'border-box',
  },
  actionPanel: {
    display: 'flex',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: '10px',
    paddingTop: '6px',
  },
  btnPreview: {
    backgroundColor: '#334155',
    color: '#ffffff',
    padding: '8px 16px',
    borderRadius: '5px',
    border: 'none',
    fontSize: '13px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  btnSave: {
    backgroundColor: '#059669',
    color: '#ffffff',
    padding: '8px 18px',
    borderRadius: '5px',
    border: 'none',
    fontSize: '13px',
    fontWeight: 600,
    cursor: 'pointer',
  },
  modalOverlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 9998,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '16px',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: '8px',
    width: '100%',
    maxWidth: '960px',
    overflow: 'hidden',
    boxShadow: '0 20px 35px rgba(0, 0, 0, 0.25)',
  },
  closeBtn: {
    backgroundColor: 'transparent',
    color: '#ffffff',
    border: 'none',
    fontSize: '18px',
    fontWeight: 700,
    cursor: 'pointer',
    padding: '0 6px',
  },
};