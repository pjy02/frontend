import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "@workspace/ui/components/button";
import {
  postSubscribe as createSubscribe,
  putSubscribe as updateSubscribe,
} from "@workspace/ui/services/admin/admin";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { LoadingState, NotFoundState } from "@/components/states";
import { SubscriptionPlansStatus } from "@/components/subscription-plans-status";
import { useSubscribe } from "@/stores/subscribe";
import SubscribeForm from "./subscribe-form";

interface ProductRouteEditorProps {
  productId?: number;
}

export function ProductRouteEditor({ productId }: ProductRouteEditorProps) {
  const { t } = useTranslation("product");
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const { fetchSubscribes, getSubscribeById, loaded, loadFailed } =
    useSubscribe();
  const [saving, setSaving] = useState(false);
  const product =
    productId === undefined ? undefined : getSubscribeById(productId);
  const isEditing = productId !== undefined;

  const close = () =>
    navigate({
      replace: true,
      resetScroll: false,
      search,
      to: "/dashboard/product",
    });

  const backTitle = t("productManagement", "Product management");
  const fallbackTitle = isEditing ? t("editSubscribe") : t("createSubscribe");

  if (isEditing && !loaded) {
    return (
      <div className="admin-workspace-page">
        <PageHeader
          back={{
            label: backTitle,
            search: search as Record<string, unknown>,
            to: "/dashboard/product",
          }}
          title={fallbackTitle}
        />
        {loadFailed ? (
          <div className="mx-auto w-full max-w-4xl py-8">
            <SubscriptionPlansStatus />
          </div>
        ) : (
          <LoadingState
            className="mx-auto w-full max-w-4xl py-8"
            label={t("loadingProduct", "Loading product")}
            rows={8}
          />
        )}
      </div>
    );
  }

  if (isEditing && !product) {
    return (
      <div className="admin-workspace-page">
        <PageHeader
          back={{
            label: backTitle,
            search: search as Record<string, unknown>,
            to: "/dashboard/product",
          }}
          title={fallbackTitle}
        />
        <NotFoundState
          action={
            <Button asChild variant="outline">
              <Link resetScroll={false} search={search} to="/dashboard/product">
                {t("backToProducts", "Back to products")}
              </Link>
            </Button>
          }
          description={t(
            "productNotFoundDescription",
            "The product may have been removed or is no longer available."
          )}
          title={t("productNotFound", "Product not found")}
        />
      </div>
    );
  }

  return (
    <div className="v2-drill-enter flex min-w-0 flex-1 flex-col">
      <SubscribeForm<API.SubscribeItem>
        backLabel={backTitle}
        initialValues={product}
        loading={saving}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) return close();
        }}
        onSubmit={async (values) => {
          setSaving(true);
          try {
            if (product) {
              await updateSubscribe({
                ...product,
                ...values,
              } as API.UpdateSubscribeRequest);
              toast.success(t("updateSuccess"));
            } else {
              await createSubscribe({
                ...values,
                show: false,
                sell: false,
              } as unknown as API.CreateSubscribeRequest);
              toast.success(t("createSuccess"));
            }
            await fetchSubscribes();
            return true;
          } finally {
            setSaving(false);
          }
        }}
        open
        presentation="page"
        title={fallbackTitle}
      />
    </div>
  );
}
