import React, { useEffect, useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { FaFileDownload, FaEdit, FaTrash, FaFileUpload, FaSearch, FaRedo } from 'react-icons/fa';
import PrimaryOrdersSummaryTable from './primaryOrdersTable';
import api from '../../api';
import { getDefaultDates, formatDateToDisplay, formatDateToValue } from '../utils/helpers';
import { fetchDistributorDetails } from '../../redux/distributorSlice';
import { fetchProductDetails } from '../../redux/productSlice';
import OrderFormToEditOrder from './orderFormToEditOrder';

const parseExcelDate = (val) => {
  if (val === null || val === undefined || String(val).trim() === '') {
    return null;
  }

  const numVal = Number(val);
  if (!isNaN(numVal) && numVal > 10000) {
    const dateObj = XLSX.SSF.parse_date_code(numVal);
    if (dateObj) {
      const year = dateObj.y;
      const month = String(dateObj.m).padStart(2, '0');
      const day = String(dateObj.d).padStart(2, '0');
      return `${year}-${month}-${day}`;
    }
  }

  if (typeof val === 'string') {
    const cleanStr = val.trim();
    const delimiter = cleanStr.includes('-') ? '-' : cleanStr.includes('/') ? '/' : null;
    if (delimiter) {
      const parts = cleanStr.split(delimiter);
      if (parts.length === 3 && parts[0].length === 2 && parts[2].length === 4) {
        return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
      }
    }
  }

  const dateObj = new Date(val);
  if (!isNaN(dateObj.getTime())) {
    return dateObj.toISOString().split('T')[0];
  }

  return null;
};

// const PREDEFINED_SIZE_ORDER = [
//   'XS', 'S', 'M', 'L', 'XL', '2XL', 'XXL', '3XL', '4XL', '5XL',
//   'ONE SIZE', '30inch', '32inch', '34inch', '36inch', '38inch', '40inch', '42inch'
// ];
// const activeProducts = useMemo(() => {
//     if (!Array.isArray(allowedCategoryForCurrentDist) || allowedCategoryForCurrentDist.length === 0) {
//       return [];
//     }

//     const normalizedAllowed = new Set(allowedCategoryForCurrentDist);

//     return (productData || []).filter((product) => {
//       const isActive =
//         String(product?.status || '').trim().toLowerCase() === 'active';
//       if (!isActive) return false;

//       const productCategories = parseCategoryTokens(product?.distributor_allowed_category);
//       return productCategories.some((cat) => normalizedAllowed.has(cat));
//     });
//   }, [productData, allowedCategoryForCurrentDist]);



// const sizes = useMemo(() => {
//     if (!Array.isArray(activeProducts)) return [];

//     const rawUniqueSizes = [
//       ...new Set(
//         activeProducts
//           .map((item) => item?.variant?.toString().trim())
//           .filter(Boolean)
//       )
//     ];

//     return sortSizes(rawUniqueSizes);
//   }, [activeProducts]);

const mapExcelRowToDbFields = (row) => ({
  order_no: row['Order No'] || row['order_no'] || null,
  order_date: parseExcelDate(row['Order Date'] || row['order_date']),
  distributor_name: row['Distributor Name'] || row['distributor_name'] || null,
  distributor_code: row['Distributor Code'] || row['distributor_code'] || null,
  territory_zone: row['Territory Zone'] || row['territory_zone'] || null,
  total_qty:
    row['Total Qty'] || row['total_qty_in_box'] !== undefined
      ? Number(row['Total Qty'] ?? row['total_qty_in_box'])
      : 0,
  total_amount:
    row['Total Amount'] || row['total_amount'] !== undefined
      ? Number(row['Total Amount'] ?? row['total_amount'])
      : 0,
});

const generateAllColumns = (data) => {
  if (!Array.isArray(data) || data.length === 0 || !data[0] || typeof data[0] !== 'object') {
    return [
      { key: 'order_no', label: 'Order No' },
      { key: 'order_date', label: 'Order Date', isDate: true },
      { key: 'distributor_name', label: 'Distributor Name' },
      { key: 'distributor_code', label: 'Distributor Code' },
      { key: 'territory_zone', label: 'Territory Zone' },
      { key: 'total_qty_in_box', label: 'Total Qty (Box)', isNumeric: true },
      { key: 'total_amount', label: 'Total Amount', isCurrency: true },
      { key: 'created_at', label: 'Created At', isDate: true },
    ];
  }

  return Object.keys(data[0]).map((key) => ({
    key,
    label: key.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase()),
    isDate: key.toLowerCase().includes('date') || key.toLowerCase().includes('created_at'),
    isNumeric: key.toLowerCase().includes('qty'),
    isCurrency: key.toLowerCase().includes('amount') || key.toLowerCase().includes('value'),
  }));
};

const PrimaryOrdersSummary = () => {
  const dispatch = useDispatch();

  const { user } = useSelector((state) => state.auth || {});
  const userRole = String(user?.role || '').trim().toLowerCase();
  const isAdmin = userRole === 'admin';
  // console.log(isAdmin);

  const { productData = [] } = useSelector((state) => state.product || {});
  const { distributorData = [] } = useSelector((state) => state.distributor || {});

  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const { defaultFrom, defaultTo } = getDefaultDates();
  const [fromDate, setFromDate] = useState(searchParams.get('from_date') || defaultFrom);
  const [toDate, setToDate] = useState(searchParams.get('to_date') || defaultTo);
  const [territory, setTerritory] = useState(searchParams.get('territory') || '');
  const [searchCodeName, setSearchCodeName] = useState(searchParams.get('search_code_name') || '');

  // Inline Edit States
  const [editingOrderData, setEditingOrderData] = useState(null);
  const [isEditing, setIsEditing] = useState(false);

  // Toast States
  const [showSuccessPopup, setShowSuccessPopup] = useState(false);
  const [popupMessage, setPopupMessage] = useState('');

  // Normalize Redux product & distributor arrays in case slices wrap them in { data: [...] }
  const normalizedProducts = useMemo(
    () => (Array.isArray(productData) ? productData : productData?.data || []),
    [productData]
  );

  const normalizedDistributors = useMemo(
    () => (Array.isArray(distributorData) ? distributorData : distributorData?.data || []),
    [distributorData]
  );

  const uniqueTerritories = useMemo(() => {
    const territories = normalizedDistributors
      .map((item) => item.territory || item.territory_zone)
      .filter(Boolean);
    return [...new Set(territories)].sort((a, b) =>
      String(a).localeCompare(String(b), undefined, { sensitivity: 'accent', numeric: true })
    );
  }, [normalizedDistributors]);

  const fetchOrdersSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get(
        `/primaryorders/primaryorders/summary?${searchParams.toString()}`,
        { withCredentials: true }
      );
      setData(response.data?.data || response.data || []);
    } catch (err) {
      console.error('Fetch Orders Error:', err);
      setError(err.response?.data?.message || 'Failed to fetch primary order summary.');
    } finally {
      setLoading(false);
    }
  };

  // Load master lists via Redux dispatch on mount & when entering edit mode if missing
  useEffect(() => {
    if (normalizedDistributors.length === 0) {
      dispatch(fetchDistributorDetails());
    }
    if (normalizedProducts.length === 0) {
      dispatch(fetchProductDetails());
    }
  }, [user?.id, isEditing, dispatch, normalizedDistributors.length, normalizedProducts.length]);

  useEffect(() => {
    fetchOrdersSummary();
  }, [user?.id, searchParams]);

  useEffect(() => {
    if (!showSuccessPopup) return;
    const timer = setTimeout(() => {
      setShowSuccessPopup(false);
    }, 2500);
    return () => clearTimeout(timer);
  }, [showSuccessPopup]);

  const handleSearchClick = () => {
    const newParams = {};
    if (fromDate) newParams.from_date = fromDate;
    if (toDate) newParams.to_date = toDate;
    if (territory) newParams.territory = territory;
    if (searchCodeName) newParams.search_code_name = searchCodeName.trim();
    setSearchParams(newParams);
  };

  const handleResetClick = () => {
    const { defaultFrom: resetFrom, defaultTo: resetTo } = getDefaultDates();
    setFromDate(resetFrom);
    setToDate(resetTo);
    setTerritory('');
    setSearchCodeName('');
    setSearchParams({});
  };

  const handleExportExcel = () => {
    if (!data || data.length === 0) {
      alert('No data available to export.');
      return;
    }
    const worksheet = XLSX.utils.json_to_sheet(data);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Primary_Orders');
    XLSX.writeFile(workbook, `Primary_Orders_Summary_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleImportExcel = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary', raw: true });
        const wsname = wb.SheetNames[0];
        const rawParsedData = XLSX.utils.sheet_to_json(wb.Sheets[wsname]);
        const formattedData = rawParsedData.map(mapExcelRowToDbFields);

        await api.put('/primaryorders/bulk', formattedData, { withCredentials: true });
        setPopupMessage('Bulk Primary Orders uploaded successfully!');
        setShowSuccessPopup(true);
        fetchOrdersSummary();
      } catch (err) {
        console.error('Upload Error:', err.response ? err.response.data : err.message);
        alert(err.response?.data?.message || 'Failed to upload Excel records to server.');
      }
    };

    reader.readAsBinaryString(file);
    e.target.value = null;
  };

  const handleEditClick = (row) => {
    const orderNo = row?.order_no;
    if (!orderNo) {
      alert('Order Number is missing for this record.');
      return;
    }

    setEditingOrderData({
      order_no: orderNo,
      order_date: row.order_date || '',
      distributor_code: row.distributor_code || '',
      distributor_name: row.distributor_name || '',
      territory: row.territory || row.territory_zone || '',
      gst_no: row.gst_no || '',
      items: Array.isArray(row.items) ? row.items : [],
    });
    setIsEditing(true);
  };

  const handleDelete = async (orderIdentifier) => {
    if (!orderIdentifier) {
      alert('Invalid order identifier for deletion.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this order summary record?')) return;
    try {
      const encodedId = encodeURIComponent(orderIdentifier);
      await api.delete(`/primaryorders/primaryorders/${encodedId}`, {
        withCredentials: true,
      });
      setPopupMessage('Order Deleted Successfully !!');
      setShowSuccessPopup(true);
      fetchOrdersSummary();
    } catch (err) {
      console.error('Delete Error:', err.response ? err.response.data : err.message);
      alert(err.response?.data?.message || 'Failed to delete record.');
    }
  };

  if (loading && !isEditing) {
    return <p style={{ padding: '20px' }}>Loading order summary details...</p>;
  }
  if (error && !isEditing) {
    return <p style={{ color: 'red', padding: '20px' }}>{error}</p>;
  }

  const baseColumns = generateAllColumns(data);

const actionColumn = {
  key: 'actions',
  label: 'Actions',
  render: (row) => (
    <div style={{ display: 'flex', gap: '8px' }}>
      <button
        type="button"
        onClick={() => handleEditClick(row)}
        style={styles.editBtn}
        title="Edit Order"
      >
        <FaEdit />
      </button>
      <button
        type="button"
        onClick={() => handleDelete(row.id || row.order_no)}
        style={styles.deleteBtn}
        title="Delete Order"
      >
        <FaTrash />
      </button>
    </div>
  ),
};

const allColumns = isAdmin ? [...baseColumns, actionColumn] : baseColumns;

return (
  <div style={{ width: '100%', minWidth: 0 }}>
    {isEditing ? (
      <div style={{ padding: '10px 20px', boxSizing: 'border-box' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '12px',
            padding: '5px 14px',
            backgroundColor: '#ffffff',
            borderRadius: '8px',
            border: '1px solid #e5e7eb',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#111827' }}>
            Edit Order ({editingOrderData?.order_no || editingOrderData?.items?.[0]?.order_no || ''})
          </h3>
          <button
            type="button"
            onClick={() => {
              setIsEditing(false);
              setEditingOrderData(null);
            }}
            style={{
              backgroundColor: '#374151',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              padding: '5px 14px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            ← Back to Summary
          </button>
        </div>

        <OrderFormToEditOrder
          INITIAL_PRODUCTS={normalizedProducts}
          DISTRIBUTORS={normalizedDistributors}
          // SIZES={['S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL']}
          SIZEZ={['S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', 'One Size']}
          initialOrderData={editingOrderData}
          orderNo={editingOrderData?.order_no || editingOrderData?.items?.[0]?.order_no}
          onSaveComplete={() => {
            setIsEditing(false);
            setEditingOrderData(null);
            setPopupMessage('Order Updated Successfully !!');
            setShowSuccessPopup(true);
            fetchOrdersSummary();
          }}
        />
      </div>
    ) : (
      <div style={styles.pageContainer}>
        <div style={styles.headerContainer}>
          <div>
            <h2 style={{ margin: 0, fontSize: '24px' }}>Primary Orders Summary</h2>
            <p style={{ margin: '4px 0 0 0', color: '#555' }}>
              Showing summary records of primary orders
            </p>
          </div>

          <div style={styles.topRightControls}>
            <button type="button" onClick={handleExportExcel} style={styles.exportBtn}>
              <FaFileDownload /> Download Excel
            </button>
            {/* <label style={styles.importBtn}>
              <FaFileUpload /> Upload Excel
              <input type="file" accept=".xlsx, .xls" onChange={handleImportExcel} hidden />
            </label> */}
          </div>
        </div>

        {/* FILTER BAR */}
        <div style={styles.filterBar}>
          <input
            type="date"
            value={formatDateToValue(fromDate)}
            onChange={(e) => setFromDate(formatDateToDisplay(e.target.value))}
            style={styles.filterInput}
          />
          <input
            type="date"
            value={formatDateToValue(toDate)}
            onChange={(e) => setToDate(formatDateToDisplay(e.target.value))}
            style={styles.filterInput}
          />
          <select
            value={territory}
            onChange={(e) => setTerritory(e.target.value)}
            style={styles.filterSelect}
          >
            <option value="">Filter by Geo Location</option>
            {uniqueTerritories.map((terr, idx) => (
              <option key={idx} value={terr}>
                {terr}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={searchCodeName}
            onChange={(e) => setSearchCodeName(e.target.value)}
            placeholder="Search by Order No or Distributor Code or Distributor Name..."
            style={styles.filterInputWide}
          />
          <button type="button" onClick={handleSearchClick} style={styles.searchBtn}>
            <FaSearch /> Search
          </button>
          <button type="button" onClick={handleResetClick} style={styles.resetBtn} title="Reset Filters">
            <FaRedo /> Reset
          </button>
        </div>

        <div style={styles.tableContainer}>
          <PrimaryOrdersSummaryTable data={data} columns={allColumns} />
          {/* <p style={styles.totalText}>Total Results: {data.length}</p> */}
        </div>
      </div>
    )}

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
  </div>
);
};

const styles = {
  pageContainer: {
    height: '100vh',
    maxHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    padding: '12px 20px',
    boxSizing: 'border-box',
  },
  headerContainer: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '15px',
    flexWrap: 'wrap',
    gap: '10px',
  },
  topRightControls: {
    display: 'flex',
    gap: '10px',
    alignItems: 'center',
  },
  tableContainer: {
    flex: 1,
    minHeight: 0,
    display: 'flex',
    flexDirection: 'column',
  },
  totalText: {
    padding: '8px 0',
    margin: 0,
    fontFamily: 'Calibri, sans-serif',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  filterBar: {
    display: 'flex',
    gap: '10px',
    alignItems: 'center',
    marginBottom: '12px',
    backgroundColor: '#ebf2fb',
    padding: '8px 12px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    flexWrap: 'wrap',
  },
  filterInput: {
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '4px',
    padding: '6px 10px',
    fontSize: '13px',
    color: '#334155',
    outline: 'none',
    width: '120px',
    textAlign: 'center',
  },
  filterSelect: {
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '4px',
    padding: '6px 10px',
    fontSize: '13px',
    color: '#334155',
    outline: 'none',
  },
  filterInputWide: {
    backgroundColor: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: '4px',
    padding: '6px 10px',
    fontSize: '13px',
    color: '#334155',
    outline: 'none',
    flex: 1,
    minWidth: '220px',
  },
  searchBtn: {
    backgroundColor: '#eab308',
    color: '#ffffff',
    border: 'none',
    padding: '6px 12px',
    borderRadius: '4px',
    fontSize: '13px',
    fontWeight: 'bold',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
  },
  resetBtn: {
    backgroundColor: '#64748b',
    color: '#ffffff',
    border: 'none',
    padding: '6px 10px',
    borderRadius: '4px',
    fontSize: '13px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '5px',
  },
  exportBtn: {
    backgroundColor: '#0284c7',
    color: '#fff',
    border: 'none',
    padding: '8px 12px',
    borderRadius: '4px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  importBtn: {
    backgroundColor: '#16a34a',
    color: '#fff',
    border: 'none',
    padding: '8px 12px',
    borderRadius: '4px',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
  },
  editBtn: {
    backgroundColor: '#f59e0b',
    color: '#fff',
    border: 'none',
    padding: '4px 8px',
    borderRadius: '4px',
    cursor: 'pointer',
  },
  deleteBtn: {
    backgroundColor: '#ef4444',
    color: '#fff',
    border: 'none',
    padding: '4px 8px',
    borderRadius: '4px',
    cursor: 'pointer',
  },
};

export default PrimaryOrdersSummary;