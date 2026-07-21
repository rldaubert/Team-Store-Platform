import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";

export const loader = async ({ request }) => {
  await authenticate.admin(request);
  return null;
};

export default function TeamStores() {
  return (
    <s-page heading="Team stores" inlineSize="base">
      <s-link slot="breadcrumb-actions" href="/app">
        Overview
      </s-link>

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
              The creation workflow will configure the organization, season,
              selling dates, products, payment model, and shipping model.
            </s-paragraph>
            <s-badge tone="info">Creation workflow is the next milestone</s-badge>
          </s-stack>
        </s-box>
      </s-section>
    </s-page>
  );
}

export const headers = (headersArgs) => {
  return boundary.headers(headersArgs);
};
