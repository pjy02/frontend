import { Button } from "@workspace/ui/components/button";
import { useTranslation } from "react-i18next";
import { useSubscribe } from "@/stores/subscribe";

export function SubscriptionPlansStatus() {
  const { t } = useTranslation("components");
  const { fetchSubscribes, loaded, loadFailed, loading } = useSubscribe();

  if (!loadFailed) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
      <span className="text-muted-foreground">
        {loaded
          ? t(
              "read.subscriptionPlansStale",
              "Could not refresh subscription plans. Showing the last loaded list."
            )
          : t(
              "read.subscriptionPlansFailed",
              "Could not load subscription plans."
            )}
      </span>
      <Button
        loading={loading}
        loadingLabel={t("read.loading", "Loading data")}
        onClick={fetchSubscribes}
        size="sm"
        type="button"
        variant="outline"
      >
        {t("read.retry", "Retry")}
      </Button>
    </div>
  );
}
