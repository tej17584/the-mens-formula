"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { notify } from "@/lib/notify";
import {
  deleteProductAction,
  setProductAvailability,
  setProductVisibility,
} from "@/actions/dashboard-products";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTranslations } from "@/i18n";

export function ProductActions({
  editHref,
  id,
  isActive,
  isAvailable,
  inventoryListPath,
  productHref,
}: {
  editHref: string;
  id: string;
  isActive: boolean;
  isAvailable: boolean;
  inventoryListPath: string;
  productHref: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const afterChange = () => {
    router.replace(inventoryListPath, { scroll: false });
    router.refresh();
  };

  const setVisibility = () =>
    startTransition(async () => {
      const result = await setProductVisibility(id, !isActive);
      if (result.error) notify.error(result.error);
      else {
        notify.success(t("dashboard.flashVisibilityUpdated"));
        afterChange();
      }
    });

  const setAvailability = () =>
    startTransition(async () => {
      const result = await setProductAvailability(id, !isAvailable);
      if (result.error) notify.error(result.error);
      else {
        notify.success(t("dashboard.flashAvailabilityUpdated"));
        afterChange();
      }
    });

  const remove = () =>
    startTransition(async () => {
      const result = await deleteProductAction(id);
      if (result.error) notify.error(result.error);
      else {
        setConfirmOpen(false);
        notify.success(t("dashboard.flashProductDeleted"));
        afterChange();
      }
    });

  const visibilityLabel = isActive
    ? t("dashboard.hideFromWeb")
    : t("dashboard.showOnWeb");
  const availabilityLabel = isAvailable
    ? t("dashboard.markUnavailable")
    : t("dashboard.markAvailable");

  const confirmDialog = (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("dashboard.deleteProduct")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("dashboard.deleteConfirmation")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={pending}
            onClick={remove}
          >
            {t("dashboard.deleteProduct")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return (
    <>
      <div className="dashboard-row-actions dashboard-row-actions-compact">
        <Link
          className="dashboard-action-button dashboard-action-edit"
          href={editHref}
        >
          {t("common.edit")}
        </Link>
        <DropdownMenu modal>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                size="icon"
                className="dashboard-more-trigger"
                aria-label={t("dashboard.moreActions")}
              >
                <MoreHorizontal />
              </Button>
            }
          />
          <DropdownMenuContent align="end" side="bottom" className="min-w-56">
            <DropdownMenuItem
              onClick={() => window.open(productHref, "_blank", "noopener")}
            >
              {t("dashboard.viewProduct")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={pending} onClick={setVisibility}>
              {visibilityLabel}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={pending} onClick={setAvailability}>
              {availabilityLabel}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={pending}
              onClick={() => setConfirmOpen(true)}
            >
              {t("dashboard.deleteProduct")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="dashboard-row-actions dashboard-row-actions-expanded">
        <Link
          className="dashboard-action-button dashboard-action-edit"
          href={editHref}
        >
          {t("common.edit")}
        </Link>
        <Link
          className="dashboard-action-button dashboard-action-visibility"
          href={productHref}
          rel="noopener noreferrer"
          target="_blank"
        >
          {t("dashboard.viewProduct")}
        </Link>
        <button
          className="dashboard-action-button dashboard-action-visibility"
          disabled={pending}
          type="button"
          onClick={setVisibility}
        >
          {visibilityLabel}
        </button>
        <button
          className="dashboard-action-button dashboard-action-visibility"
          disabled={pending}
          type="button"
          onClick={setAvailability}
        >
          {availabilityLabel}
        </button>
        <button
          className="dashboard-action-button dashboard-action-delete"
          disabled={pending}
          type="button"
          onClick={() => setConfirmOpen(true)}
        >
          {t("dashboard.deleteProduct")}
        </button>
      </div>
      {confirmDialog}
    </>
  );
}