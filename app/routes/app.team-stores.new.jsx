import { useState } from "react";
import {
  Form,
  redirect,
  useActionData,
  useLoaderData,
  useNavigation,
} from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

const normalizeSlug = (value) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

const fieldValue = (formData, name) => String(formData.get(name) || "").trim();

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  return { shop: session.shop };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const formData = await request.formData();

  const name = fieldValue(formData, "name");
  const organizationName = fieldValue(formData, "organizationName");
  const contactFirstName = fieldValue(formData, "contactFirstName");
  const contactLastName = fieldValue(formData, "contactLastName");
  const contactEmail = fieldValue(formData, "contactEmail");
  const contactPhone = fieldValue(formData, "contactPhone");
  const slug = normalizeSlug(fieldValue(formData, "slug") || name);

  if (
    !name ||
    !organizationName ||
    !contactFirstName ||
    !contactLastName ||
    !contactEmail
  ) {
    return Response.json(
      { error: "Complete all required customer and store fields." },
      { status: 400 },
    );
  }

  if (!/^\S+@\S+\.\S+$/.test(contactEmail)) {
    return Response.json(
      { error: "Enter a valid customer email address." },
      { status: 400 },
    );
  }

  if (slug.length < 3) {
    return Response.json(
      { error: "The shareable URL handle must contain at least 3 characters." },
      { status: 400 },
    );
  }

  let selectedProducts;
  try {
    selectedProducts = JSON.parse(fieldValue(formData, "productsJson"));
  } catch {
    selectedProducts = [];
  }

  if (!Array.isArray(selectedProducts) || selectedProducts.length === 0) {
    return Response.json(
      { error: "Select at least one Shopify product for this team store." },
      { status: 400 },
    );
  }

  const selectedProductIds = [
    ...new Set(
      selectedProducts
        .map((product) => String(product.shopifyProductId || ""))
        .filter((id) => id.startsWith("gid://shopify/Product/")),
    ),
  ];

  if (
    selectedProductIds.length === 0 ||
    selectedProductIds.length !== selectedProducts.length
  ) {
    return Response.json(
      { error: "One or more selected products is invalid. Select them again." },
      { status: 400 },
    );
  }

  const productResponse = await admin.graphql(
    `#graphql
      query SelectedTeamStoreProducts($ids: [ID!]!) {
        nodes(ids: $ids) {
          ... on Product {
            id
            title
            handle
            featuredMedia {
              preview {
                image {
                  url
                }
              }
            }
          }
        }
      }
    `,
    { variables: { ids: selectedProductIds } },
  );
  const productResponseJson = await productResponse.json();
  const verifiedProducts = (productResponseJson.data?.nodes || []).filter(
    Boolean,
  );

  if (verifiedProducts.length !== selectedProductIds.length) {
    return Response.json(
      {
        error:
          "One or more selected products is no longer available in Shopify.",
      },
      { status: 400 },
    );
  }

  const duplicate = await prisma.teamStore.findUnique({
    where: { shop_slug: { shop: session.shop, slug } },
    select: { id: true },
  });

  if (duplicate) {
    return Response.json(
      { error: "That shareable URL is already used by another team store." },
      { status: 400 },
    );
  }

  await prisma.teamStore.create({
    data: {
      shop: session.shop,
      name,
      slug,
      organizationName,
      contactFirstName,
      contactLastName,
      contactEmail,
      contactPhone: contactPhone || null,
      products: {
        create: verifiedProducts.map((product, index) => {
          const settings = selectedProducts.find(
            (selectedProduct) =>
              selectedProduct.shopifyProductId === product.id,
          );

          return {
            shopifyProductId: product.id,
            title: product.title,
            handle: product.handle,
            imageUrl: product.featuredMedia?.preview?.image?.url || null,
            requirementType:
              settings.requirementType === "REQUIRED" ? "REQUIRED" : "OPTIONAL",
            customizationEnabled: Boolean(settings.customizationEnabled),
            customizationLabel: settings.customizationEnabled
              ? String(settings.customizationLabel || "Personalization")
              : null,
            sortOrder: index,
          };
        }),
      },
    },
  });

  return redirect("/app/team-stores");
};

export default function NewTeamStore() {
  const { shop } = useLoaderData();
  const actionData = useActionData();
  const navigation = useNavigation();
  const shopify = useAppBridge();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [products, setProducts] = useState([]);
  const isSubmitting = navigation.state === "submitting";

  const selectProducts = async () => {
    const selection = await shopify.resourcePicker({
      type: "product",
      action: "add",
      multiple: true,
      selectionIds: products.map((product) => ({
        id: product.shopifyProductId,
      })),
    });

    if (!selection) return;

    setProducts(
      selection.map((product, index) => {
        const existing = products.find(
          (item) => item.shopifyProductId === product.id,
        );

        return (
          existing || {
            shopifyProductId: product.id,
            title: product.title,
            handle: product.handle,
            imageUrl: product.images?.[0]?.originalSrc || null,
            requirementType: index === 0 ? "REQUIRED" : "OPTIONAL",
            customizationEnabled: false,
            customizationLabel: "Name or athlete number",
          }
        );
      }),
    );
  };

  const updateProduct = (productId, updates) => {
    setProducts((current) =>
      current.map((product) =>
        product.shopifyProductId === productId
          ? { ...product, ...updates }
          : product,
      ),
    );
  };

  const removeProduct = (productId) => {
    setProducts((current) =>
      current.filter((product) => product.shopifyProductId !== productId),
    );
  };

  return (
    <s-page heading="Create team store" inlineSize="base">
      <s-link slot="breadcrumb-actions" href="/app/team-stores">
        Team stores
      </s-link>

      {actionData?.error && (
        <s-banner heading="Team store could not be created" tone="critical">
          <s-paragraph>{actionData.error}</s-paragraph>
        </s-banner>
      )}

      <Form method="post">
        <input
          type="hidden"
          name="productsJson"
          value={JSON.stringify(products)}
        />

        <s-stack direction="block" gap="base">
          <s-section heading="Basics">
            <s-stack direction="block" gap="base">
              <s-text-field
                label="Team store name"
                name="name"
                value={name}
                required
                onInput={(event) => {
                  const nextName = event.currentTarget.value;
                  setName(nextName);
                  if (!slugEdited) setSlug(normalizeSlug(nextName));
                }}
              />
              <s-text-field
                label="Organization / customer name"
                name="organizationName"
                required
                autocomplete="organization"
              />
            </s-stack>
          </s-section>

          <s-section heading="Customer contact">
            <s-grid
              gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))"
              gap="base"
            >
              <s-text-field
                label="First name"
                name="contactFirstName"
                required
                autocomplete="given-name"
              />
              <s-text-field
                label="Last name"
                name="contactLastName"
                required
                autocomplete="family-name"
              />
              <s-email-field
                label="Email"
                name="contactEmail"
                required
                autocomplete="email"
              />
              <s-text-field
                label="Phone"
                name="contactPhone"
                autocomplete="tel"
              />
            </s-grid>
          </s-section>

          <s-section heading="Shareable URL">
            <s-stack direction="block" gap="small-300">
              <s-text-field
                label="URL handle"
                name="slug"
                value={slug}
                required
                onInput={(event) => {
                  setSlugEdited(true);
                  setSlug(normalizeSlug(event.currentTarget.value));
                }}
              />
              <s-box padding="base" background="subdued" borderRadius="base">
                <s-text color="subdued">Storefront URL</s-text>
                <s-paragraph>
                  https://{shop}/apps/team-stores/{slug || "your-team-store"}
                </s-paragraph>
              </s-box>
            </s-stack>
          </s-section>

          <s-section heading="Products and customization">
            <s-stack direction="block" gap="base">
              <s-paragraph>
                Select products from Shopify, mark each as required or optional,
                and choose whether athletes can provide personalization.
              </s-paragraph>
              <s-button
                type="button"
                onClick={selectProducts}
                icon="product-add"
              >
                {products.length === 0 ? "Select products" : "Change products"}
              </s-button>

              {products.length === 0 ? (
                <s-box
                  padding="large-200"
                  borderWidth="base"
                  borderColor="subdued"
                  borderRadius="base"
                >
                  <s-stack
                    direction="block"
                    gap="small-300"
                    alignItems="center"
                  >
                    <s-icon type="product-list" tone="neutral" />
                    <s-text color="subdued">No products selected</s-text>
                  </s-stack>
                </s-box>
              ) : (
                <s-stack direction="block" gap="base">
                  {products.map((product) => (
                    <s-box
                      key={product.shopifyProductId}
                      padding="base"
                      borderWidth="base"
                      borderColor="subdued"
                      borderRadius="base"
                    >
                      <s-stack direction="block" gap="base">
                        <s-stack
                          direction="inline"
                          gap="base"
                          justifyContent="space-between"
                          alignItems="center"
                        >
                          <s-heading>{product.title}</s-heading>
                          <s-button
                            type="button"
                            variant="tertiary"
                            tone="critical"
                            icon="delete"
                            accessibilityLabel={`Remove ${product.title}`}
                            onClick={() =>
                              removeProduct(product.shopifyProductId)
                            }
                          />
                        </s-stack>

                        <s-grid
                          gridTemplateColumns="repeat(auto-fit, minmax(220px, 1fr))"
                          gap="base"
                        >
                          <s-select
                            label="Product grouping"
                            value={product.requirementType}
                            onChange={(event) =>
                              updateProduct(product.shopifyProductId, {
                                requirementType: event.currentTarget.value,
                              })
                            }
                          >
                            <s-option value="REQUIRED">
                              Required uniform
                            </s-option>
                            <s-option value="OPTIONAL">
                              Optional spirit wear
                            </s-option>
                          </s-select>
                          <s-checkbox
                            label="Allow athlete personalization"
                            checked={product.customizationEnabled}
                            onChange={(event) =>
                              updateProduct(product.shopifyProductId, {
                                customizationEnabled:
                                  event.currentTarget.checked,
                              })
                            }
                          />
                        </s-grid>

                        {product.customizationEnabled && (
                          <s-text-field
                            label="Personalization prompt"
                            value={product.customizationLabel}
                            onInput={(event) =>
                              updateProduct(product.shopifyProductId, {
                                customizationLabel: event.currentTarget.value,
                              })
                            }
                          />
                        )}
                      </s-stack>
                    </s-box>
                  ))}
                </s-stack>
              )}
            </s-stack>
          </s-section>

          <s-stack direction="inline" gap="base" justifyContent="end">
            <s-button href="/app/team-stores" variant="secondary">
              Cancel
            </s-button>
            <s-button
              type="submit"
              variant="primary"
              {...(isSubmitting ? { loading: true } : {})}
            >
              Create team store
            </s-button>
          </s-stack>
        </s-stack>
      </Form>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
