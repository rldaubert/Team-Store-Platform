import { boundary } from "@shopify/shopify-app-react-router/server";
import { useLoaderData } from "react-router";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  const [totalStores, draftStores, selectedProducts] = await Promise.all([
    prisma.teamStore.count({ where: { shop: session.shop } }),
    prisma.teamStore.count({ where: { shop: session.shop, status: "DRAFT" } }),
    prisma.teamStoreProduct.count({
      where: { teamStore: { shop: session.shop } },
    }),
  ]);
  const response = await admin.graphql(`
    #graphql
    query DashboardShopName {
      shop {
        name
      }
    }
  `);
  const responseJson = await response.json();

  return {
    shopName: responseJson.data?.shop?.name || "your Shopify store",
    totalStores,
    draftStores,
    selectedProducts,
  };
};

export default function Index() {
  const { shopName, totalStores, draftStores, selectedProducts } =
    useLoaderData();
  const overviewMetrics = [
    { label: "Total stores", value: totalStores, icon: "store" },
    { label: "Draft stores", value: draftStores, icon: "edit" },
    {
      label: "Selected products",
      value: selectedProducts,
      icon: "product-list",
    },
    { label: "Open now", value: "0", icon: "live" },
  ];

  return (
    <s-page heading="Team Store Omni" inlineSize="base">
      <s-button
        slot="primary-action"
        href="/app/team-stores"
        variant="primary"
        icon="plus"
      >
        Manage team stores
      </s-button>

      <s-banner heading={`Connected to ${shopName}`} tone="success">
        <s-paragraph>
          Your app is installed and ready. Create the first team store, assign
          products, and publish a shareable storefront for athletes and
          families.
        </s-paragraph>
      </s-banner>

      <s-section heading="Overview">
        <s-grid
          gridTemplateColumns="repeat(auto-fit, minmax(150px, 1fr))"
          gap="base"
        >
          {overviewMetrics.map((metric) => (
            <s-box
              key={metric.label}
              padding="base"
              borderWidth="base"
              borderColor="subdued"
              borderRadius="base"
              background="subdued"
            >
              <s-stack direction="block" gap="small-200">
                <s-stack direction="inline" gap="small-200" alignItems="center">
                  <s-icon type={metric.icon} tone="neutral" />
                  <s-text color="subdued">{metric.label}</s-text>
                </s-stack>
                <s-heading>{metric.value}</s-heading>
              </s-stack>
            </s-box>
          ))}
        </s-grid>
      </s-section>

      <s-section heading="Recent team stores">
        <s-box
          padding="large-200"
          borderWidth="base"
          borderColor="subdued"
          borderRadius="base"
        >
          <s-stack direction="block" gap="base" alignItems="center">
            <s-icon type="store-managed" tone="info" />
            <s-heading>No team stores yet</s-heading>
            <s-paragraph>
              Team stores will appear here with their season, selling window,
              status, and order activity.
            </s-paragraph>
            <s-button href="/app/team-stores" variant="primary">
              Set up the first team store
            </s-button>
          </s-stack>
        </s-box>
      </s-section>

      <s-section heading="Launch checklist" slot="aside">
        <s-stack direction="block" gap="base">
          <s-stack direction="inline" gap="small-300" alignItems="center">
            <s-icon type="check-circle-filled" tone="success" />
            <s-text type="strong">Connect Shopify store</s-text>
          </s-stack>
          <s-stack direction="inline" gap="small-300" alignItems="center">
            <s-icon type="circle" tone="neutral" />
            <s-text>Create a team store</s-text>
          </s-stack>
          <s-stack direction="inline" gap="small-300" alignItems="center">
            <s-icon type="circle" tone="neutral" />
            <s-text>Assign required and optional products</s-text>
          </s-stack>
          <s-stack direction="inline" gap="small-300" alignItems="center">
            <s-icon type="circle" tone="neutral" />
            <s-text>Publish the storefront</s-text>
          </s-stack>
        </s-stack>
      </s-section>

      <s-section heading="What comes next" slot="aside">
        <s-paragraph>
          The next build step adds the team store data model and creation
          workflow: organization, season, dates, products, payment, and
          shipping.
        </s-paragraph>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
