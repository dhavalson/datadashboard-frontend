import React, { useEffect, useState, useMemo } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { fetchProductDetails } from '../../redux/productSlice';
import { fetchDistributorDetails } from '../../redux/distributorSlice';
import OrderForm from './orderForm';
import { FetchDistributor } from './FetchDistributor';

const PREDEFINED_SIZE_ORDER = [
  'XS', 'S', 'M', 'L', 'XL', '2XL', 'XXL', '3XL', '4XL', '5XL',
  'ONE SIZE', 'FREE SIZE', 'FS',
  '30INCH', '32INCH', '34INCH', '36INCH', '38INCH', '40INCH', '42INCH',
];

const sortSizes = (sizeArray) => {
  if (!Array.isArray(sizeArray)) return [];

  return [...sizeArray].sort((a, b) => {
    const cleanA = String(a || '').trim().toUpperCase();
    const cleanB = String(b || '').trim().toUpperCase();

    const indexA = PREDEFINED_SIZE_ORDER.indexOf(cleanA);
    const indexB = PREDEFINED_SIZE_ORDER.indexOf(cleanB);

    if (indexA !== -1 && indexB !== -1) return indexA - indexB;
    if (indexA !== -1) return -1;
    if (indexB !== -1) return 1;

    const numA = parseInt(cleanA.replace(/\D/g, ''), 10);
    const numB = parseInt(cleanB.replace(/\D/g, ''), 10);

    if (!isNaN(numA) && !isNaN(numB)) {
      return numA - numB;
    }

    return cleanA.localeCompare(cleanB);
  });
};

const styles = {
  container: {
    padding: '24px',
    width: '100%',
    minHeight: '100%',
    boxSizing: 'border-box',
    backgroundColor: '#f8fafc',
    display: 'flex',
    alignItems: 'flex-start',
  },
  card: {
    width: '100%',
    maxWidth: '780px',
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    padding: '24px',
    boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
    boxSizing: 'border-box',
  },
  headerBlock: {
    marginBottom: '20px',
    paddingBottom: '14px',
    borderBottom: '1px solid #f1f5f9',
  },
  heading: {
    margin: '0 0 4px 0',
    fontSize: '21px',
    fontWeight: '700',
    color: '#0f172a',
    letterSpacing: '-0.01em',
  },
  subHeading: {
    margin: 0,
    fontSize: '13.5px',
    color: '#64748b',
  },
  categoryContainer: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '16px',
    alignItems: 'stretch',
  },
  categoryButton: {
    flex: '1 1 280px',
    minWidth: '260px',
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    padding: '16px 18px',
    borderRadius: '10px',
    border: '1px solid #cbd5e1',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease, background-color 0.16s ease',
    boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    boxSizing: 'border-box',
  },
  boxCard: {
    backgroundColor: '#f2fbf2',
    borderColor: '#9fd6a2',
  },
  pcsCard: {
    backgroundColor: '#f8fafc',
    borderColor: '#cbd5e1',
  },
  categoryButtonHover: {
    transform: 'translateY(-2px)',
    boxShadow: '0 8px 18px rgba(15, 23, 42, 0.08)',
    borderColor: '#0f172a',
  },
  iconBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '44px',
    height: '44px',
    borderRadius: '10px',
    fontSize: '12px',
    fontWeight: '800',
    letterSpacing: '0.04em',
    flexShrink: 0,
  },
  boxBadge: {
    backgroundColor: '#ceedcb',
    color: '#14532d',
    border: '1px solid #86efac',
  },
  pcsBadge: {
    backgroundColor: '#e2e8f0',
    color: '#1e293b',
    border: '1px solid #cbd5e1',
  },
  buttonTextGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '3px',
    flex: 1,
    minWidth: 0,
  },
  buttonTitle: {
    fontSize: '16px',
    fontWeight: '700',
    color: '#0f172a',
  },
  buttonSubtitle: {
    fontSize: '12.5px',
    fontWeight: '400',
    color: '#475569',
  },
  arrowIcon: {
    fontSize: '18px',
    fontWeight: '700',
    color: '#334155',
    flexShrink: 0,
  },
  orderFormContainer: {
    width: '100%',
    minHeight: '100%',
    overflowY: 'auto',
    overflowX: 'auto',
    padding: '16px 20px 48px 20px',
    boxSizing: 'border-box',
    backgroundColor: '#f8fafc',
  },
  backButton: {
    padding: '8px 16px',
    marginBottom: '14px',
    fontSize: '13.5px',
    fontWeight: '600',
    color: '#ffffff',
    backgroundColor: '#1e293b',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
  },
};

export default function OrderFormBoxPcsWise() {
  const dispatch = useDispatch();
  const { productData = [] } = useSelector((state) => state.product || {});
  const { user } = useSelector((state) => state.auth || {});

  const [products, setProducts] = useState([]);
  const [selectedBoxPcs, setSelectedBoxPcs] = useState(null);
  const [sizes, setSizes] = useState([]);
  const [DISTRIBUTORS = [], DISTRI_ALLOWED_GROUP = {}] = FetchDistributor();
  const [selectedDistributor, setSelectedDistributor] = useState(null);
  const [hoveredKey, setHoveredKey] = useState(null);

  const normalizedProductList = useMemo(
    () => (Array.isArray(productData) ? productData : productData?.data || []),
    [productData]
  );

  const DISTRIBUTORS_ACTIVE = useMemo(
    () =>
      (Array.isArray(DISTRIBUTORS) ? DISTRIBUTORS : []).filter(
        (item) => String(item?.status || '').trim().toLowerCase() === 'active'
      ),
    [DISTRIBUTORS]
  );

  const distributorName = selectedDistributor?.distributor_name || '';
  const allowedGroupsForCurrentDist = DISTRI_ALLOWED_GROUP[distributorName] || [];

  const activeProducts = useMemo(
    () =>
      normalizedProductList.filter(
        (product) => String(product?.status || '').trim().toLowerCase() === 'active'
      ),
    [normalizedProductList]
  );

  useEffect(() => {
    dispatch(fetchDistributorDetails());
    dispatch(fetchProductDetails());
  }, [dispatch, user?.id]);

  const sortedBoxPcs = useMemo(() => {
    const units = [
      ...new Set(normalizedProductList.map((item) => item?.standard_unit).filter(Boolean)),
    ];
    return units.sort((a, b) =>
      String(a || '').localeCompare(String(b || ''))
    );
  }, [normalizedProductList]);

  const handleClick = (boxPcs) => {
    setSelectedBoxPcs(boxPcs);

    const filteredProducts = boxPcs
      ? activeProducts.filter((item) => item?.standard_unit === boxPcs)
      : activeProducts;

    setProducts(filteredProducts);

    const rawUniqueSizes = [
      ...new Set(
        filteredProducts
          .map((item) => item?.variant?.toString().trim())
          .filter(Boolean)
      ),
    ];

    setSizes(sortSizes(rawUniqueSizes));
  };

  const handleBackToBoxPcs = () => {
    setSelectedBoxPcs(null);
    setProducts([]);
  };

  if (selectedBoxPcs) {
    return (
      <div style={styles.orderFormContainer}>
        <button
          type="button"
          onClick={handleBackToBoxPcs}
          style={styles.backButton}
        >
          ← Back to Select Order in Box or Pcs
        </button>
        <OrderForm
          INITIAL_PRODUCTS={products}
          DISTRIBUTORS={DISTRIBUTORS_ACTIVE}
          SIZES={sizes}
          selectedDistributor={selectedDistributor}
          setSelectedDistributor={setSelectedDistributor}
          DISTRI_ALLOWED_GROUP={allowedGroupsForCurrentDist}
        />
      </div>
    );
  }

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.headerBlock}>
          <h2 style={styles.heading}>Select to Order in Box or Pcs</h2>
          <p style={styles.subHeading}>
            Choose how you want to enter quantities for this order
          </p>
        </div>

        <div style={styles.categoryContainer}>
          {sortedBoxPcs.map((p_category, index) => {
            const isBox = String(p_category).toLowerCase() === 'box';
            const key = p_category || index;
            const isHovered = hoveredKey === key;

            return (
              <button
                type="button"
                key={key}
                onMouseEnter={() => setHoveredKey(key)}
                onMouseLeave={() => setHoveredKey(null)}
                onClick={() => handleClick(p_category)}
                style={{
                  ...styles.categoryButton,
                  ...(isBox ? styles.boxCard : styles.pcsCard),
                  ...(isHovered ? styles.categoryButtonHover : null),
                }}
              >
                <span
                  style={{
                    ...styles.iconBadge,
                    ...(isBox ? styles.boxBadge : styles.pcsBadge),
                  }}
                >
                  {isBox ? 'BOX' : 'PCS'}
                </span>

                <span style={styles.buttonTextGroup}>
                  <span style={styles.buttonTitle}>
                    {isBox ? 'Order In BOX' : 'Order In PCS'}
                  </span>
                  {/* <span style={styles.buttonSubtitle}>
                    {isBox ? 'Order by standard pack / carton' : 'Order by individual unit'}
                  </span> */}
                  <span style={styles.buttonSubtitle}>
                    {isBox ? 'Articles supplied in Boxes will appear only' : 'Articles supplied in Pcs will appear only'}
                  </span>
                </span>

                <span style={styles.arrowIcon}>→</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}