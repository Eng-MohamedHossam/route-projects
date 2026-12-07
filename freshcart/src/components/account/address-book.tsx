"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, MapPin, Plus, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";

import { FormAlert } from "@/components/auth/form-alert";
import { FormField } from "@/components/auth/form-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { applyApiError } from "@/lib/forms/apply-api-error";
import { useActionErrorHandler, useSessionExpiryRedirect } from "@/lib/query/action-errors";
import {
  useAddAddress,
  useAddresses,
  useRemoveAddress,
} from "@/lib/query/addresses";
import {
  addressFormSchema,
  type AddressFormValues,
} from "@/lib/validation/addresses";
import type { Address } from "@/types/api";

const fields = ["name", "details", "phone", "city"] as const;

function AddressBookSkeleton() {
  return (
    <div className="mt-6 space-y-4" aria-hidden>
      <div className="grid gap-4 sm:grid-cols-2">
        <Skeleton className="h-32 rounded-2xl" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
      <Skeleton className="h-52 rounded-2xl" />
    </div>
  );
}

function addressLabel(address: Address) {
  return address.name?.trim() || address.details;
}

export function AddressBook() {
  const addressesQuery = useAddresses();
  const addAddress = useAddAddress();
  const removeAddress = useRemoveAddress();
  const onActionError = useActionErrorHandler();

  useSessionExpiryRedirect(addressesQuery.error);

  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [addressToRemove, setAddressToRemove] = useState<Address | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressFormSchema),
    defaultValues: { name: "", details: "", phone: "", city: "" },
  });

  const addresses = addressesQuery.data?.data ?? [];
  const busy = isSubmitting || addAddress.isPending || removeAddress.isPending;

  // This component talks only to the BFF. The session token stays in the
  // HttpOnly cookie, and the BFF validates and owns the upstream request.
  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    setSuccess(null);

    try {
      await addAddress.mutateAsync({
        ...(values.name.trim() ? { name: values.name.trim() } : {}),
        details: values.details,
        phone: values.phone,
        city: values.city,
      });
      reset();
      setSuccess("Address added. It is now available at checkout.");
    } catch (error) {
      applyApiError(error, fields, setError, setFormError);
    }
  });

  async function confirmRemove() {
    if (!addressToRemove) return;

    try {
      await removeAddress.mutateAsync(addressToRemove._id);
      setAddressToRemove(null);
      setSuccess("Address removed.");
      setFormError(null);
    } catch (error) {
      setAddressToRemove(null);
      onActionError(error, {
        fallback: "We couldn't remove that address. Please try again.",
      });
    }
  }

  if (addressesQuery.isLoading) return <AddressBookSkeleton />;

  if (addressesQuery.isError) {
    return (
      <div className="mt-6 space-y-4">
        <FormAlert>
          We couldn&apos;t load your saved addresses right now.
        </FormAlert>
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-full px-4"
          disabled={addressesQuery.isFetching}
          onClick={() => void addressesQuery.refetch()}
        >
          {addressesQuery.isFetching ? "Trying again…" : "Try again"}
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-6">
      {success ? <FormAlert variant="success">{success}</FormAlert> : null}
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      {addresses.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((address) => (
            <li
              key={address._id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-secondary/20 p-4"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-forest">
                  {address.name?.trim() || "Saved address"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {address.details}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {address.city}
                </p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {address.phone}
                </p>
              </div>

              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="w-fit rounded-full"
                disabled={busy}
                aria-label={`Remove address ${addressLabel(address)}`}
                onClick={() => setAddressToRemove(address)}
              >
                <Trash2 aria-hidden className="size-3.5" />
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed border-border/80 bg-secondary/20 p-6 text-center">
          <MapPin aria-hidden className="mx-auto size-6 text-terracotta" />
          <p className="mt-2 text-sm font-semibold text-forest">
            No saved addresses yet
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add one below to reuse it at checkout.
          </p>
        </div>
      )}

      <form
        onSubmit={onSubmit}
        noValidate
        aria-busy={isSubmitting}
        className="rounded-2xl border border-border/70 bg-background p-4 sm:p-5"
      >
        <h3 className="font-heading text-lg font-semibold text-forest">
          Add an address
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          These details are saved to your account and can be selected at
          checkout.
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <FormField
            id="address-name"
            label="Full name"
            optional
            error={errors.name?.message}
            className="sm:col-span-2"
          >
            <Input
              id="address-name"
              autoComplete="name"
              placeholder="Name for the courier"
              className="h-11 rounded-xl px-3"
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={
                errors.name ? "address-name-error" : undefined
              }
              disabled={busy}
              {...register("name")}
            />
          </FormField>

          <FormField
            id="address-details"
            label="Street address"
            error={errors.details?.message}
            className="sm:col-span-2"
          >
            <Input
              id="address-details"
              autoComplete="street-address"
              placeholder="Building, street, area"
              className="h-11 rounded-xl px-3"
              aria-invalid={errors.details ? true : undefined}
              aria-describedby={
                errors.details ? "address-details-error" : undefined
              }
              disabled={busy}
              {...register("details")}
            />
          </FormField>

          <FormField
            id="address-city"
            label="City"
            error={errors.city?.message}
          >
            <Input
              id="address-city"
              autoComplete="address-level2"
              placeholder="Cairo"
              className="h-11 rounded-xl px-3"
              aria-invalid={errors.city ? true : undefined}
              aria-describedby={
                errors.city ? "address-city-error" : undefined
              }
              disabled={busy}
              {...register("city")}
            />
          </FormField>

          <FormField
            id="address-phone"
            label="Phone"
            error={errors.phone?.message}
          >
            <Input
              id="address-phone"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="01012345678"
              className="h-11 rounded-xl px-3"
              aria-invalid={errors.phone ? true : undefined}
              aria-describedby={
                errors.phone ? "address-phone-error" : undefined
              }
              disabled={busy}
              {...register("phone")}
            />
          </FormField>
        </div>

        <Button
          type="submit"
          disabled={busy}
          className="mt-5 h-11 rounded-full px-5"
        >
          {isSubmitting ? (
            <>
              <Loader2 aria-hidden className="size-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Plus aria-hidden className="size-4" />
              Add address
            </>
          )}
        </Button>
      </form>

      <Dialog
        open={addressToRemove !== null}
        onOpenChange={(open) => {
          if (!open) setAddressToRemove(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove this address?</DialogTitle>
            <DialogDescription>
              {addressToRemove
                ? `${addressToRemove.name?.trim() || "Saved address"} — ${addressToRemove.details}, ${addressToRemove.city}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <DialogClose asChild>
              <Button
                type="button"
                variant="outline"
                disabled={removeAddress.isPending}
              >
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              disabled={removeAddress.isPending}
              onClick={() => void confirmRemove()}
            >
              {removeAddress.isPending ? (
                <>
                  <Loader2 aria-hidden className="size-4 animate-spin" />
                  Removing…
                </>
              ) : (
                "Remove address"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
