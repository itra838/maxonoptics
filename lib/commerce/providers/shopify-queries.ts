import { OPTICS_METAFIELDS } from '../optics'

// Storefront GraphQL documents. Metafield selection is generated from OPTICS_METAFIELDS so the
// registry stays the single source of truth.

export const METAFIELD_IDENTIFIERS = `[${OPTICS_METAFIELDS.map((f) => `{namespace: "optics", key: "${f.key}"}`).join(', ')}]`

const MONEY = 'amount currencyCode'
const IMAGE = 'url altText width height'

const VARIANT_FIELDS = `
    id
    title
    sku
    barcode
    availableForSale
    currentlyNotInStock
    quantityAvailable
    weight
    weightUnit
    selectedOptions { name value }
    price { ${MONEY} }
    compareAtPrice { ${MONEY} }
    image { ${IMAGE} }`

const MERCHANDISE_PRODUCT = `product {
        id
        handle
        title
        vendor
        metafields(identifiers: ${METAFIELD_IDENTIFIERS}) { namespace key type value }
      }`

export const PRODUCT_FRAGMENT = `
fragment ProductFields on Product {
  id
  handle
  title
  vendor
  productType
  descriptionHtml
  tags
  options { name values }
  priceRange { minVariantPrice { ${MONEY} } maxVariantPrice { ${MONEY} } }
  compareAtPriceRange { minVariantPrice { ${MONEY} } maxVariantPrice { ${MONEY} } }
  featuredImage { ${IMAGE} }
  images(first: 20) { nodes { ${IMAGE} } }
  variants(first: 100) { nodes {${VARIANT_FIELDS}
  } }
  collections(first: 10) { nodes { handle title } }
  metafields(identifiers: ${METAFIELD_IDENTIFIERS}) { namespace key type value }
}`

export const CART_FRAGMENT = `
fragment CartFields on Cart {
  id
  checkoutUrl
  totalQuantity
  attributes { key value }
  cost { subtotalAmount { ${MONEY} } totalAmount { ${MONEY} } }
  lines(first: 100) {
    nodes {
      id
      quantity
      attributes { key value }
      cost { totalAmount { ${MONEY} } }
      merchandise {
        ... on ProductVariant {${VARIANT_FIELDS}
          ${MERCHANDISE_PRODUCT}
        }
      }
    }
  }
}`

const COLLECTION_FIELDS = `id handle title description image { ${IMAGE} }`
const USER_ERRORS = 'userErrors { field message code }'

export const COLLECTIONS_QUERY = `query Collections { collections(first: 20) { nodes { ${COLLECTION_FIELDS} } } }`

export const COLLECTION_QUERY = `query CollectionByHandle($handle: String!, $first: Int!, $after: String) {
  collection(handle: $handle) {
    ${COLLECTION_FIELDS}
    products(first: $first, after: $after) { nodes { ...ProductFields } pageInfo { hasNextPage endCursor } }
  }
}${PRODUCT_FRAGMENT}`


export const PRODUCT_QUERY = `query ProductByHandle($handle: String!) {
  product(handle: $handle) { ...ProductFields }
}${PRODUCT_FRAGMENT}`

export const PRODUCTS_QUERY = `query Products($first: Int!, $after: String) {
  products(first: $first, after: $after) { nodes { ...ProductFields } pageInfo { hasNextPage endCursor } }
}${PRODUCT_FRAGMENT}`

export const PRODUCTS_SEARCH_QUERY = `query ProductsSearch($query: String!, $first: Int!, $after: String) {
  products(first: $first, after: $after, query: $query) { nodes { ...ProductFields } pageInfo { hasNextPage endCursor } }
}${PRODUCT_FRAGMENT}`

export const VARIANT_NODES_QUERY = `query VariantNodes($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on ProductVariant {${VARIANT_FIELDS}
      ${MERCHANDISE_PRODUCT}
    }
  }
}`

export const GET_CART_QUERY = `query GetCart($id: ID!) {
  cart(id: $id) { ...CartFields }
}${CART_FRAGMENT}`

export const CART_CREATE_MUTATION = `mutation CartCreate($input: CartInput!) {
  cartCreate(input: $input) { cart { ...CartFields } ${USER_ERRORS} }
}${CART_FRAGMENT}`

export const CART_LINES_ADD_MUTATION = `mutation CartLinesAdd($cartId: ID!, $lines: [CartLineInput!]!) {
  cartLinesAdd(cartId: $cartId, lines: $lines) { cart { ...CartFields } ${USER_ERRORS} }
}${CART_FRAGMENT}`

export const CART_LINES_UPDATE_MUTATION = `mutation CartLinesUpdate($cartId: ID!, $lines: [CartLineUpdateInput!]!) {
  cartLinesUpdate(cartId: $cartId, lines: $lines) { cart { ...CartFields } ${USER_ERRORS} }
}${CART_FRAGMENT}`

export const CART_LINES_REMOVE_MUTATION = `mutation CartLinesRemove($cartId: ID!, $lineIds: [ID!]!) {
  cartLinesRemove(cartId: $cartId, lineIds: $lineIds) { cart { ...CartFields } ${USER_ERRORS} }
}${CART_FRAGMENT}`

export const CART_ATTRIBUTES_UPDATE_MUTATION = `mutation CartAttributesUpdate($cartId: ID!, $attributes: [AttributeInput!]!) {
  cartAttributesUpdate(cartId: $cartId, attributes: $attributes) { cart { ...CartFields } ${USER_ERRORS} }
}${CART_FRAGMENT}`
