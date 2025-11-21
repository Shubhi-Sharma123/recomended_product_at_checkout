import '@shopify/ui-extensions/preact';
import { render } from 'preact';
import { useCartLines, 
  useApi, 
  useApplyCartLinesChange,
  useSelectedPaymentOptions,
  useAvailablePaymentOptions,
  useDeliveryGroup
} from '@shopify/ui-extensions/checkout/preact';
import { useEffect, useState } from 'preact/hooks';

export default function extension() {
  render(<Extension />, document.body);
}

function Extension() {
    const firstDeliveryGroup = useDeliveryGroup(
    shopify.deliveryGroups.value[0],
  );

  if (!firstDeliveryGroup) {
    return null;
  }

  const selectedDeliveryOption = firstDeliveryGroup?.selectedDeliveryOption;
  
  const applyCartLinesChange = useApplyCartLinesChange();
  const { query, i18n} = useApi();
  const cartLines = useCartLines();
  const availablePaymentOptions = useAvailablePaymentOptions();
  const selectedPaymentOptions = useSelectedPaymentOptions();
  
  const [recommended, setRecommended] = useState([]);
  const [addingId, setAddingId] = useState(null);
  const [removingId, setRemovingId] = useState(null);
  const [quantities, setQuantities] = useState({});

  useEffect(() => {
  console.log("Extension loaded!");
}, []);

  useEffect(() => {
    if (availablePaymentOptions && availablePaymentOptions.length > 0) {
      // console.log('Available Payment Options:', availablePaymentOptions);
    }
  }, [availablePaymentOptions]);
  useEffect(() => {
    if (selectedPaymentOptions) {
      // console.log('Selected Payment Options:', selectedPaymentOptions[0]);
      if(selectedPaymentOptions[0].type == 'paymentOnDelivery'){
        // console.log("cash on delivery");
      }else if(selectedPaymentOptions[0].type == 'creditCard'){
        // console.log("payment by card/UPI");
        
      }
    }
    // console.log("selected shipping option=>>>>>>>>", selectedDeliveryOption?.title)
  }, [selectedPaymentOptions]);

  function isInCart(variantId) {
    return cartLines.some(line => line.merchandise.id === variantId);
  }

  useEffect(() => {
    async function fetchMetafields() {
      const productMap = new Map();

      for (const line of cartLines) {
        const productId = line.merchandise.product.id;
        const response = await query(`
          query {
            product(id: "${productId}") {
              title
              metafield(namespace: "custom", key: "recommended_products") {
                value
              }
            }
          }
        `);

        const metafieldValue = response.data?.product?.metafield?.value;
        if (!metafieldValue) continue;

        let recommendedProductIds = [];
        try {
          recommendedProductIds = JSON.parse(metafieldValue);
        } catch {
          console.warn('Invalid metafield format for product', productId);
        }

        for (const gid of recommendedProductIds) {
          if (productMap.has(gid)) continue;

          const productRes = await query(`
            query {
              product(id: "${gid}") {
                title
                featuredImage {
                  url
                }
                variants(first: 1) {
                  edges {
                    node {
                      id
                      price {
                        amount
                      }
                      compareAtPrice {
                        amount
                      }
                    }
                  }
                }
              }
            }
          `);
          const productData = productRes.data?.product;
          if (productData) productMap.set(gid, productData);
        }
      }

      setRecommended(Array.from(productMap.values()));
    }

    fetchMetafields();
  }, [cartLines, query]);
    
  async function handleAddToCart(variantId) {
    const quantity = quantities[variantId] || 1;
    setAddingId(variantId);

    const result = await applyCartLinesChange({
      type: 'addCartLine',
      merchandiseId: variantId,
      quantity: 1,
    });

    if (result.type === 'error') {
      console.error(result.message);
      setAddingId(null);
      return;
    }

    setAddingId('added-' + variantId);
    setTimeout(() => setAddingId(null), 1000);
  }

  async function removeFromCart(variantIdToRemove) {
    setRemovingId(variantIdToRemove);

    const lineToRemove = cartLines.find(
      (line) => line.merchandise.id === variantIdToRemove
    );

    if (lineToRemove) {
      const newQuantity = lineToRemove.quantity - 1;

      if (newQuantity > 0) {
        const result = await applyCartLinesChange({
          type: 'updateCartLine',
          id: lineToRemove.id,
          quantity: newQuantity,
        });

        if (result.type === 'error') {
          console.error('Failed to decrease quantity', result.message);
        } else {
          console.log('Decreased quantity by 1');
        }
      } else {
        const result = await applyCartLinesChange({
          type: 'removeCartLine',
          id: lineToRemove.id,
          quantity: 1, 
        });

        if (result.type === 'error') {
          console.error('Failed to remove item', result.message);
        } else {
          console.log('Removed line completely');
        }
      }
    } else {
      console.log('Variant not found in cart.');
    }

    setTimeout(() => setRemovingId(null), 1000);
  }

  if (!recommended.length) return <s-text>Loading...</s-text>;

  return (
    <s-stack gap="large-200">
      <s-divider />
      <s-heading level={2}>Recommended Products</s-heading>
      <s-scroll-box blockSize="auto" padding="small" maxBlockSize="250px">
        <s-stack gap="base">
          {recommended.map((pro) => {
            const firstVariant = pro.variants?.edges?.[0]?.node;
            const price = firstVariant?.price?.amount;
            const compareAtPrice = firstVariant?.compareAtPrice?.amount;
            const variantId = firstVariant?.id;

            const isAdding = addingId === variantId;
            const isRemoving = removingId === variantId;
            const inCart = isInCart(variantId);

            return (
              <s-grid
                key={variantId}
                gap="base"
                gridTemplateColumns="64px 1fr auto auto"
                alignItems="center"
              >
                <s-image
                  src={pro.featuredImage?.url}
                  alt={pro.title}
                  aspectRatio="1"
                  borderWidth="base"
                  borderRadius="large-100"
                />

                <s-stack gap="none">
                  <s-text>{pro.title}</s-text>
                  {compareAtPrice ? (
                    <s-text>
                      <s-text>{i18n.formatCurrency(price)}</s-text>
                    </s-text>
                  ) : (
                    <s-text>{i18n.formatCurrency(price)}</s-text>
                  )}
                </s-stack>
                <s-button
                  variant="secondary"
                  tone="neutral"
                  inlineSize="fit-content"
                  disabled={isAdding}
                  onClick={() => handleAddToCart(variantId)}
                >
                  {isAdding ? <s-spinner></s-spinner> : 'Add'}
                </s-button>
                {inCart && (
                  <s-button
                    variant="secondary"
                    tone="critical"
                    inlineSize="fit-content"
                    disabled={isRemoving}
                    onClick={() => removeFromCart(variantId)}
                  >
                    {isRemoving ? <s-spinner></s-spinner> : <s-icon type="delete" />}
                  </s-button>
                )}
              </s-grid>
            );
          })}
        </s-stack>
      </s-scroll-box>
    </s-stack>
  );
}
