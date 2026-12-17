<script setup lang="ts">
import { PAKISTAN_PROVINCES } from "@kiranabar/validation";
import { CITY_SUGGESTIONS, type AddressField, type AddressForm } from "~/utils/address-form";

/**
 * A Pakistani address form -- the checkout's delivery address and, when it's
 * different, its billing address. `idPrefix` keeps element ids unique when
 * both are on the page.
 */
const props = defineProps<{
  idPrefix: string;
  errors: Partial<Record<AddressField, string>>;
  /** Ask for a mobile number (the delivery address's contact). */
  withPhone?: boolean;
  /** The mobile number may be left blank (a billing address's). */
  phoneOptional?: boolean;
}>();

const model = defineModel<AddressForm>({ required: true });

function update(key: AddressField, event: Event) {
  const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
  model.value = { ...model.value, [key]: value };
}

function errorId(key: AddressField) {
  return props.errors[key] ? `${props.idPrefix}-${key}-error` : undefined;
}

function inputClasses(key: AddressField) {
  return props.errors[key]
    ? "border-red-400 focus:border-red-500 focus:ring-red-500"
    : "border-gray-300 focus:border-indigo-500 focus:ring-indigo-500";
}

const countryCodeId = computed(() => `${props.idPrefix}-phone-country-code`);
const citiesId = computed(() => `${props.idPrefix}-cities`);
</script>

<template>
  <div class="space-y-4">
    <div class="grid gap-4 sm:grid-cols-2">
      <label class="block text-sm font-medium text-gray-700">
        Full name
        <input
          :value="model.recipientName"
          type="text"
          autocomplete="name"
          :aria-invalid="errors.recipientName ? 'true' : undefined"
          :aria-describedby="errorId('recipientName')"
          class="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:ring-1 focus:outline-none"
          :class="inputClasses('recipientName')"
          @input="update('recipientName', $event)"
        />
        <span
          v-if="errors.recipientName"
          :id="errorId('recipientName')"
          class="mt-1 block text-xs font-normal text-red-600"
          >{{ errors.recipientName }}</span
        >
      </label>

      <label v-if="withPhone" class="block text-sm font-medium text-gray-700">
        {{ phoneOptional ? "Mobile number (optional)" : "Mobile number" }}
        <span class="relative mt-1 block">
          <span
            :id="countryCodeId"
            class="pointer-events-none absolute inset-y-0 left-0 flex items-center border-r border-gray-300 pr-2.5 pl-3 text-sm text-gray-500"
            >+92</span
          >
          <input
            :value="model.phone"
            type="tel"
            inputmode="tel"
            autocomplete="tel-national"
            placeholder="300 1234567"
            :aria-invalid="errors.phone ? 'true' : undefined"
            :aria-describedby="
              errors.phone ? `${countryCodeId} ${errorId('phone')}` : countryCodeId
            "
            class="block w-full rounded-md border bg-white py-2 pr-3 pl-16 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:ring-1 focus:outline-none"
            :class="inputClasses('phone')"
            @input="update('phone', $event)"
          />
        </span>
        <span
          v-if="errors.phone"
          :id="errorId('phone')"
          class="mt-1 block text-xs font-normal text-red-600"
          >{{ errors.phone }}</span
        >
        <span v-else-if="!phoneOptional" class="mt-1 block text-xs font-normal text-gray-500"
          >We may call to confirm your order.</span
        >
      </label>
    </div>

    <label class="block text-sm font-medium text-gray-700">
      Address
      <input
        :value="model.line1"
        type="text"
        autocomplete="address-line1"
        placeholder="House, street and area"
        :aria-invalid="errors.line1 ? 'true' : undefined"
        :aria-describedby="errorId('line1')"
        class="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:ring-1 focus:outline-none"
        :class="inputClasses('line1')"
        @input="update('line1', $event)"
      />
      <span
        v-if="errors.line1"
        :id="errorId('line1')"
        class="mt-1 block text-xs font-normal text-red-600"
        >{{ errors.line1 }}</span
      >
    </label>

    <label class="block text-sm font-medium text-gray-700">
      Nearest landmark (optional)
      <input
        :value="model.line2"
        type="text"
        autocomplete="address-line2"
        :aria-invalid="errors.line2 ? 'true' : undefined"
        :aria-describedby="errorId('line2')"
        class="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:ring-1 focus:outline-none"
        :class="inputClasses('line2')"
        @input="update('line2', $event)"
      />
    </label>

    <div class="grid gap-4 sm:grid-cols-2">
      <label class="block text-sm font-medium text-gray-700">
        Province
        <span class="relative mt-1 block">
          <select
            :value="model.state"
            autocomplete="address-level1"
            :aria-invalid="errors.state ? 'true' : undefined"
            :aria-describedby="errorId('state')"
            class="block w-full cursor-pointer appearance-none rounded-md border bg-white py-2 pr-9 pl-3 text-sm shadow-sm focus:ring-1 focus:outline-none"
            :class="[inputClasses('state'), model.state ? 'text-gray-900' : 'text-gray-400']"
            @change="update('state', $event)"
          >
            <option value="" disabled>Choose a province</option>
            <option
              v-for="province in PAKISTAN_PROVINCES"
              :key="province"
              :value="province"
              class="text-gray-900"
            >
              {{ province }}
            </option>
          </select>
          <DropdownArrow />
        </span>
        <span
          v-if="errors.state"
          :id="errorId('state')"
          class="mt-1 block text-xs font-normal text-red-600"
          >{{ errors.state }}</span
        >
      </label>

      <label class="block text-sm font-medium text-gray-700">
        City
        <span class="relative mt-1 block">
          <!-- Typeable, with suggestions: not every town can be listed. The browser's
               own suggestions arrow is invisible but still clickable under ours. -->
          <input
            :value="model.city"
            type="text"
            :list="citiesId"
            autocomplete="address-level2"
            placeholder="Choose or type a city"
            :aria-invalid="errors.city ? 'true' : undefined"
            :aria-describedby="errorId('city')"
            class="block w-full appearance-none rounded-md border bg-white py-2 pr-9 pl-3 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:ring-1 focus:outline-none [&::-webkit-calendar-picker-indicator]:opacity-0"
            :class="inputClasses('city')"
            @input="update('city', $event)"
          />
          <DropdownArrow />
        </span>
        <span
          v-if="errors.city"
          :id="errorId('city')"
          class="mt-1 block text-xs font-normal text-red-600"
          >{{ errors.city }}</span
        >
      </label>
      <datalist :id="citiesId">
        <option v-for="city in CITY_SUGGESTIONS" :key="city" :value="city" />
      </datalist>
    </div>

    <div class="grid gap-4 sm:grid-cols-2">
      <label class="block text-sm font-medium text-gray-700">
        Postal code (optional)
        <input
          :value="model.postalCode"
          type="text"
          inputmode="numeric"
          autocomplete="postal-code"
          :aria-invalid="errors.postalCode ? 'true' : undefined"
          :aria-describedby="errorId('postalCode')"
          class="mt-1 block w-full rounded-md border bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:ring-1 focus:outline-none"
          :class="inputClasses('postalCode')"
          @input="update('postalCode', $event)"
        />
        <span
          v-if="errors.postalCode"
          :id="errorId('postalCode')"
          class="mt-1 block text-xs font-normal text-red-600"
          >{{ errors.postalCode }}</span
        >
      </label>
    </div>
  </div>
</template>
