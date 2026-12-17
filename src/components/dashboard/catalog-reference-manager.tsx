"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { notify } from "@/lib/notify";
import {
  manageBrandAction,
  manageCategoryAction,
  type ReferenceActionState,
} from "@/actions/dashboard-references";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useTranslations } from "@/i18n";

const initialState: ReferenceActionState = {};

type ReferenceAction = (
  previousState: ReferenceActionState,
  formData: FormData,
) => Promise<ReferenceActionState>;

function ReferencePanel({
  action,
  kind,
  values,
}: {
  action: ReferenceAction;
  kind: "brand" | "category";
  values: { id: string; name: string; slug: string; productCount: number }[];
}) {
  const t = useTranslations();
  const form = useRef<HTMLFormElement>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [editing, setEditing] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [state, formAction, pending] = useActionState(action, initialState);

  useEffect(() => {
    if (state.success === "created") {
      form.current?.reset();
      notify.success(t("dashboard.referenceCreated"), {
        id: "dashboard-reference-created",
      });
    }
    if (state.success === "updated") {
      setEditing(null);
      notify.success(t("dashboard.referenceUpdated"), {
        id: "dashboard-reference-updated",
      });
    }
    if (state.success === "deleted") {
      notify.success(t("dashboard.referenceDeleted"), {
        id: "dashboard-reference-deleted",
      });
    }
  }, [state.success, t]);

  const isBrand = kind === "brand";
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardDescription>
              {isBrand ? t("dashboard.brands") : t("dashboard.categories")}
            </CardDescription>
            <CardTitle>
              {isBrand
                ? t("dashboard.manageBrands")
                : t("dashboard.manageCategories")}
            </CardTitle>
          </div>
          <Badge variant="secondary">{values.length}</Badge>
        </div>
        <p className="dashboard-field-help">
          {isBrand ? t("dashboard.brandHelp") : t("dashboard.categoryHelp")}
        </p>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form
          ref={form}
          className="dashboard-reference-create"
          action={formAction}
        >
          <input name="intent" type="hidden" value="create" />
          <Input
            name="name"
            placeholder={t("dashboard.referenceName")}
            required
          />
          <Button disabled={pending} type="submit">
            {isBrand ? t("dashboard.addBrand") : t("dashboard.addCategory")}
          </Button>
        </form>
        {state.error ? (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        ) : null}
        <ul className="dashboard-reference-list">
          {values.map((value) => {
            const isEditing = editing?.id === value.id;
            return (
              <li key={value.id}>
                {isEditing ? (
                  <form
                    className="dashboard-reference-edit"
                    action={formAction}
                  >
                    <input name="intent" type="hidden" value="update" />
                    <input name="id" type="hidden" value={value.id} />
                    <Input
                      autoFocus
                      defaultValue={editing.name}
                      name="name"
                      required
                      aria-label={t("dashboard.editReferenceName")}
                    />
                    <div className="dashboard-reference-edit-actions">
                      <button
                        className="dashboard-action-button dashboard-action-edit"
                        disabled={pending}
                        type="submit"
                      >
                        {t("common.save")}
                      </button>
                      <button
                        className="dashboard-action-button dashboard-action-visibility"
                        disabled={pending}
                        type="button"
                        onClick={() => setEditing(null)}
                      >
                        {t("common.cancel")}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="dashboard-reference-copy">
                      <strong>{value.name}</strong>
                      <small>{value.slug}</small>
                    </div>
                    <div className="dashboard-reference-actions">
                      <span>
                        {value.productCount} {t("dashboard.associatedProducts")}
                      </span>
                      <div className="dashboard-reference-buttons">
                        <button
                          aria-label={`${t("common.edit")} ${value.name}`}
                          className="dashboard-action-button dashboard-action-edit"
                          type="button"
                          onClick={() =>
                            setEditing({ id: value.id, name: value.name })
                          }
                        >
                          {t("common.edit")}
                        </button>
                        <button
                          aria-label={`${t("common.delete")} ${value.name}`}
                          className="dashboard-action-button dashboard-action-delete"
                          disabled={value.productCount > 0}
                          title={
                            value.productCount > 0
                              ? t("dashboard.referenceInUse")
                              : undefined
                          }
                          type="button"
                          onClick={() =>
                            setPendingDelete({
                              id: value.id,
                              name: value.name,
                            })
                          }
                        >
                          {t("common.delete")}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
      <AlertDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("dashboard.deleteReferenceTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("dashboard.deleteReferenceConfirmation")} {pendingDelete?.name}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending}
              type="button"
              onClick={() => {
                if (!pendingDelete) return;
                const formData = new FormData();
                formData.set("id", pendingDelete.id);
                formData.set("intent", "delete");
                setPendingDelete(null);
                startTransition(() => {
                  formAction(formData);
                });
              }}
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

export function CatalogReferenceManager({
  brands,
  categories,
}: {
  brands: { id: string; name: string; slug: string; productCount: number }[];
  categories: {
    id: string;
    name: string;
    slug: string;
    productCount: number;
  }[];
}) {
  return (
    <div className="dashboard-reference-grid dashboard-readable dashboard-reference-type">
      <ReferencePanel action={manageBrandAction} kind="brand" values={brands} />
      <ReferencePanel
        action={manageCategoryAction}
        kind="category"
        values={categories}
      />
    </div>
  );
}
