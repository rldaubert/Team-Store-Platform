import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }) => {
  const { session } = await authenticate.admin(request);
  const stores = await prisma.teamStore.findMany({
    where: { shop: session.shop },
    orderBy: { updatedAt: "desc" },
    include: { _count: { select: { products: true } } },
  });

  return {
    shop: session.shop,
    stores: stores.map((store) => ({
      id: store.id,
      name: store.name,
      slug: store.slug,
      organizationName: store.organizationName,
      contactName: `${store.contactFirstName} ${store.contactLastName}`,
      contactEmail: store.contactEmail,
      status: store.status,
      productCount: store._count.products,
    })),
  };
};

export default function TeamStores() {
  const { shop, stores } = useLoaderData();

  return (
    <s-page heading="Team stores" inlineSize="base">
      <s-link slot="breadcrumb-actions" href="/app">
        Overview
      </s-link>
      <s-button
        slot="primary-action"
        href="/app/team-stores/new"
        variant="primary"
        icon="plus"
      >
        Create team store
      </s-button>

      {stores.length === 0 ? (
        <s-section>
          <s-box
            padding="large-300"
            borderWidth="base"
            borderColor="subdued"
            borderRadius="base"
          >
            <s-stack direction="block" gap="base" alignItems="center">
              <s-icon type="store-managed" tone="info" />
              <s-heading>Create your first team store</s-heading>
              <s-paragraph>
                Add the customer contact, reserve a shareable URL, and select
                the required and optional Shopify products for the store.
              </s-paragraph>
              <s-button href="/app/team-stores/new" variant="primary">
                Create team store
              </s-button>
            </s-stack>
          </s-box>
        </s-section>
      ) : (
        <s-section
          heading={`${stores.length} team ${stores.length === 1 ? "store" : "stores"}`}
        >
          <s-stack direction="block" gap="base">
            {stores.map((store) => (
              <s-box
                key={store.id}
                padding="base"
                borderWidth="base"
                borderColor="subdued"
                borderRadius="base"
              >
                <s-grid
                  gridTemplateColumns="minmax(220px, 2fr) minmax(180px, 1fr) auto"
                  gap="base"
                  alignItems="center"
                >
                  <s-stack direction="block" gap="small-200">
                    <s-stack
                      direction="inline"
                      gap="small-300"
                      alignItems="center"
                    >
                      <s-heading>{store.name}</s-heading>
                      <s-badge tone="info">
                        {store.status.toLowerCase()}
                      </s-badge>
                    </s-stack>
                    <s-text color="subdued">{store.organizationName}</s-text>
                    <s-text color="subdued">
                      {shop}/apps/team-stores/{store.slug}
                    </s-text>
                  </s-stack>
                  <s-stack direction="block" gap="small-200">
                    <s-text type="strong">{store.productCount} products</s-text>
                    <s-text color="subdued">
                      {store.contactName} · {store.contactEmail}
                    </s-text>
                  </s-stack>
                  <s-button variant="secondary" disabled>
                    Edit soon
                  </s-button>
                </s-grid>
              </s-box>
            ))}
          </s-stack>
        </s-section>
      )}
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
