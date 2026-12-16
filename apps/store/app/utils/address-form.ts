/** One address as typed into a checkout form. `phone` is only asked for on the delivery address. */
export interface AddressForm {
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
}

export type AddressField = keyof AddressForm;

export function emptyAddress(): AddressForm {
  return {
    recipientName: "",
    phone: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
  };
}

/** The biggest cities, offered as suggestions -- any other city can still be typed. */
export const CITY_SUGGESTIONS = [
  "Karachi",
  "Lahore",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Hyderabad",
  "Gujranwala",
  "Sialkot",
  "Bahawalpur",
  "Sargodha",
  "Abbottabad",
  "Sukkur",
];
