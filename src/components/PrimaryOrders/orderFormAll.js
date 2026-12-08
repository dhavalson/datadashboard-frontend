import React, { useEffect, useState, useMemo } from 'react';
import OrderForm from './orderForm';
import '../../app.css';
import { useSelector, useDispatch } from 'react-redux';
import { fetchProductDetails } from '../../redux/productSlice';
import { FetchDistributor } from './FetchDistributor';
import { fetchDistributorDetails } from '../../redux/distributorSlice';

const PREDEFINED_SIZE_ORDER = [
  'XS', 'S', 'M', 'L', 'XL', '2XL', 'XXL', '3XL', '4XL', '5XL',
  'ONE SIZE', '30inch', '32inch', '34inch', '36inch', '38inch', '40inch', '42inch'
];

const cleanToken = (val) =>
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
        // Fall back to delimiter split if not valid JSON
      }
    }

    return trimmed
      .replace(/^\{|\}$/g, '')
      .split(/[,|/]+/)
      .map(cleanToken)
      .filter(Boolean);
  }

  const single = cleanToken(rawValue);
  return single ? [single] : [];
};

const sortSizes = (sizeArray) => {
  if (!Array.isArray(sizeArray)) return [];

  return [...sizeArray].sort((a, b) => {
    const cleanA = String(a || '').trim().toUpperCase();
    const cleanB = String(b || '').trim().toUpperCase();

    const indexA = PREDEFINED_SIZE_ORDER.indexOf(cleanA);
    const indexB = PREDEFINED_SIZE_ORDER.indexOf(cleanB);

    if (indexA !== -1 && indexB !== -1) {
      return indexA - indexB;
    }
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

export default function OrderFormAll() {
  const dispatch = useDispatch();

  const { user } = useSelector((state) => state.auth || {});
  const { productData = [], productLoading, productError } = useSelector((state) => state.product || {});
  const [DISTRIBUTORS = [], DISTRI_ALLOWED_GROUP = {}, loadingD] = FetchDistributor();

  const DISTRIBUTORS_ACTIVE = useMemo(
    () =>
      (DISTRIBUTORS || []).filter(
        (item) => String(item?.status || '').trim().toLowerCase() === 'active'
      ),
    [DISTRIBUTORS]
  );

  const [selectedDistributor, setSelectedDistributor] = useState(null);

  const distributorName = (
    selectedDistributor?.distributor_name ||
    selectedDistributor?.name ||
    ''
  ).trim();

  // Resolve allowed categories for the active distributor (direct field first, then lookup map)
  const allowedCategoryForCurrentDist = useMemo(() => {
    const directAllowed =
      selectedDistributor?.allowed_category ?? selectedDistributor?.secondary_category;

    if (directAllowed != null) {
      return parseCategoryTokens(directAllowed);
    }

    if (!distributorName || !DISTRI_ALLOWED_GROUP) return [];

    if (Array.isArray(DISTRI_ALLOWED_GROUP[distributorName])) {
      return parseCategoryTokens(DISTRI_ALLOWED_GROUP[distributorName]);
    }

    const matchedKey = Object.keys(DISTRI_ALLOWED_GROUP).find(
      (key) => key.trim().toLowerCase() === distributorName.toLowerCase()
    );

    return matchedKey ? parseCategoryTokens(DISTRI_ALLOWED_GROUP[matchedKey]) : [];
  }, [selectedDistributor, distributorName, DISTRI_ALLOWED_GROUP]);

  // Unique normalized categories across product_master
  const uniqueProductCategories = useMemo(() => {
    const categoriesSet = new Set();

    (productData || []).forEach((product) => {
      parseCategoryTokens(product?.distributor_allowed_category).forEach((cat) => {
        categoriesSet.add(cat);
      });
    });

    return Array.from(categoriesSet);
  }, [productData]);

  // Filter active products matching distributor's allowed_category (empty/blank => no products allowed)
  const activeProducts = useMemo(() => {
    if (!Array.isArray(allowedCategoryForCurrentDist) || allowedCategoryForCurrentDist.length === 0) {
      return [];
    }

    const normalizedAllowed = new Set(allowedCategoryForCurrentDist);

    return (productData || []).filter((product) => {
      const isActive =
        String(product?.status || '').trim().toLowerCase() === 'active';
      if (!isActive) return false;

      const productCategories = parseCategoryTokens(product?.distributor_allowed_category);
      return productCategories.some((cat) => normalizedAllowed.has(cat));
    });
  }, [productData, allowedCategoryForCurrentDist]);

  // Compute unique sorted sizes from filtered activeProducts
  const sizes = useMemo(() => {
    if (!Array.isArray(activeProducts)) return [];

    const rawUniqueSizes = [
      ...new Set(
        activeProducts
          .map((item) => item?.variant?.toString().trim())
          .filter(Boolean)
      )
    ];

    return sortSizes(rawUniqueSizes);
  }, [activeProducts]);

  // Set default selected distributor from active distributors
  useEffect(() => {
    if (DISTRIBUTORS_ACTIVE.length > 0 && !selectedDistributor) {
      // setSelectedDistributor(DISTRIBUTORS_ACTIVE[0]);
      setSelectedDistributor(null);
    }
  }, [DISTRIBUTORS_ACTIVE, selectedDistributor]);

  // Dispatch data fetching thunks
  useEffect(() => {
    dispatch(fetchProductDetails());
    dispatch(fetchDistributorDetails());
  }, [dispatch, user?.id]);

  if (productLoading || loadingD) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-xs font-mono text-gray-500">
        Loading Master Inventory Grid Matrix...
      </div>
    );
  }

  if (productError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 text-xs font-mono text-red-500 font-bold p-6 text-center">
        {productError}
      </div>
    );
  }
  console.log({
  selectedDistributor,
  allowedCategoryForCurrentDist,
  productDataLength: productData?.length,
  sampleProduct: productData?.[0],
  activeCount: productData?.filter((p) => String(p?.status || '').trim().toLowerCase() === 'active').length,
  activeProducts: activeProducts,
  matchingCategoryCount: productData?.filter((p) =>
    allowedCategoryForCurrentDist.includes(
      String(p?.distributor_allowed_category ?? '').replace(/[{}[\]"]/g, '').trim().toLowerCase()
    )
  ).length,
});

  return (
    <OrderForm
      INITIAL_PRODUCTS={activeProducts}
      DISTRIBUTORS={DISTRIBUTORS_ACTIVE}
      SIZES={sizes}
      // DISTRI_ALLOWED_GROUP={allowedCategoryForCurrentDist}
      selectedDistributor={selectedDistributor}
      setSelectedDistributor={setSelectedDistributor}
    />
  );
}