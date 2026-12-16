<script setup lang="ts">
import type { MyReview, Review, ReviewSummary } from "@kiranabar/types";
import { writeReviewSchema } from "@kiranabar/validation";
import type { ReviewSort } from "~/composables/useReviews";

// The product page's reviews: a summary, the list (sortable, a page at a
// time), and -- for a signed-in buyer -- their own review to write, edit, or
// delete. Who counts as a buyer is the API's call (`canReview`).
const props = defineProps<{ product: string }>();

const { fetchReviews, fetchMyReview, writeMyReview, deleteMyReview } = useReviews();
const { user } = useAuth();

const STAR_PATH =
  "M10.868 2.884c-.321-.772-1.415-.772-1.736 0l-1.83 4.401-4.753.381c-.833.067-1.171 1.107-.536 1.651l3.62 3.102-1.106 4.637c-.194.813.691 1.456 1.405 1.02L10 15.591l4.069 2.485c.713.436 1.598-.207 1.404-1.02l-1.106-4.637 3.62-3.102c.635-.544.297-1.584-.536-1.65l-4.752-.382-1.831-4.401Z";

// --- The list -------------------------------------------------------------

const sort = ref<ReviewSort>("newest");
const page = ref(1);
const items = ref<Review[]>([]);
const total = ref(0);
const summary = ref<ReviewSummary | null>(null);
const listError = ref(false);
const loadingMore = ref(false);

// The first page is server-rendered with the product page.
const { data: firstPage, error: firstPageError } = await useAsyncData(
  `reviews:${props.product}`,
  () => fetchReviews(props.product, { page: 1, sort: "newest" }),
);
if (firstPage.value) {
  items.value = firstPage.value.items;
  total.value = firstPage.value.total;
  summary.value = firstPage.value.summary;
}
listError.value = !!firstPageError.value;

/** Starts the list again from its first page, e.g. after a new sort or a new review. */
async function reload() {
  try {
    const result = await fetchReviews(props.product, { page: 1, sort: sort.value });
    page.value = 1;
    items.value = result.items;
    total.value = result.total;
    summary.value = result.summary;
    listError.value = false;
  } catch {
    listError.value = true;
  }
}

watch(sort, reload);

async function showMore() {
  loadingMore.value = true;
  try {
    const result = await fetchReviews(props.product, { page: page.value + 1, sort: sort.value });
    page.value = result.page;
    items.value = [...items.value, ...result.items];
    total.value = result.total;
  } catch {
    listError.value = true;
  } finally {
    loadingMore.value = false;
  }
}

const count = computed(() => summary.value?.count ?? 0);
const breakdown = computed(() =>
  ([5, 4, 3, 2, 1] as const).map((stars) => {
    const n = summary.value?.breakdown[stars] ?? 0;
    return {
      stars,
      label: `${stars} ${stars === 1 ? "star" : "stars"}`,
      count: n,
      width: barWidth(count.value === 0 ? 0 : n / count.value),
    };
  }),
);

/** A share of reviews as a Tailwind width class (no inline styles). */
function barWidth(share: number): string {
  const steps = [
    "w-0",
    "w-1/12",
    "w-2/12",
    "w-3/12",
    "w-4/12",
    "w-5/12",
    "w-6/12",
    "w-7/12",
    "w-8/12",
    "w-9/12",
    "w-10/12",
    "w-11/12",
    "w-full",
  ];
  return steps[Math.round(share * 12)]!;
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

// --- The shopper's own review ----------------------------------------------

const mine = ref<MyReview | null>(null);
const editing = ref(false);
const thanks = ref(false);

async function loadMine() {
  mine.value = null;
  if (!user.value) return;
  try {
    mine.value = await fetchMyReview(props.product);
  } catch {
    mine.value = null;
  }
}

// Browser-only: who's signed in is known from the session cookie there.
onMounted(loadMine);
watch(() => user.value?.id, loadMine);

const form = reactive({ rating: null as number | null, authorName: "", title: "", body: "" });
const hoverRating = ref<number | null>(null);
const formError = ref<string | null>(null);
const saving = ref(false);

function fillForm() {
  const own = mine.value?.review;
  form.rating = own?.rating ?? null;
  form.authorName = own?.authorName ?? mine.value?.suggestedName ?? "";
  form.title = own?.title ?? "";
  form.body = own?.body ?? "";
  formError.value = null;
}

// A fresh form whenever what we know about their review changes.
watch(mine, fillForm);

const showForm = computed(() => !!mine.value?.canReview && (editing.value || !mine.value.review));

function startEditing() {
  fillForm();
  thanks.value = false;
  editing.value = true;
}

async function submit() {
  formError.value = null;
  if (form.rating === null) {
    formError.value = "Choose a star rating.";
    return;
  }
  const parsed = writeReviewSchema.safeParse({
    rating: form.rating,
    authorName: form.authorName,
    title: form.title,
    body: form.body,
  });
  if (!parsed.success) {
    formError.value = parsed.error.issues[0]?.message ?? "Check your review and try again.";
    return;
  }

  saving.value = true;
  try {
    await writeMyReview(props.product, parsed.data);
    editing.value = false;
    thanks.value = true;
    await Promise.all([loadMine(), reload()]);
  } catch (error) {
    formError.value = error instanceof Error ? error.message : "Couldn't save your review.";
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!window.confirm("Delete your review? This can't be undone.")) return;
  try {
    await deleteMyReview(props.product);
    thanks.value = false;
    await Promise.all([loadMine(), reload()]);
  } catch (error) {
    formError.value = error instanceof Error ? error.message : "Couldn't delete your review.";
  }
}

const inputClass =
  "mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none";
</script>

<template>
  <section id="reviews" aria-labelledby="reviews-heading" class="scroll-mt-24">
    <h2 id="reviews-heading" class="text-2xl font-bold tracking-tight text-gray-900">
      Customer reviews
    </h2>

    <div class="mt-6 grid gap-10 lg:grid-cols-3">
      <div class="space-y-6">
        <div v-if="count > 0" data-review-summary>
          <div class="flex items-center gap-3">
            <span data-average class="text-4xl font-bold text-gray-900">{{
              summary?.average
            }}</span>
            <div>
              <StarRating :value="summary?.average ?? 0" size="lg" />
              <p class="mt-1 text-sm text-gray-500">
                Based on {{ count }} {{ count === 1 ? "review" : "reviews" }}
              </p>
            </div>
          </div>
          <ul data-breakdown class="mt-4 space-y-1.5 text-sm text-gray-600">
            <li v-for="row in breakdown" :key="row.stars" class="flex items-center gap-2">
              <span class="w-14 shrink-0">{{ row.label }}</span
              >{{ " "
              }}<span aria-hidden="true" class="h-2 flex-1 overflow-hidden rounded-full bg-gray-200"
                ><span class="block h-full rounded-full bg-[#DAA522]" :class="row.width"
              /></span>
              <span class="w-6 shrink-0 text-right">{{ row.count }}</span>
            </li>
          </ul>
        </div>

        <div data-write-review class="rounded-lg border border-gray-200 bg-white p-5">
          <p v-if="thanks" role="status" class="mb-3 text-sm font-medium text-green-700">
            Thanks for your review!
          </p>

          <p v-if="!user" class="text-sm text-gray-700">
            Bought this?
            <NuxtLink
              :to="`/account?redirect=/products/${product}`"
              class="font-semibold text-primary hover:text-primary-dark"
              >Sign in</NuxtLink
            >
            to review it.
          </p>

          <template v-else-if="mine">
            <div v-if="mine.review && !editing" data-my-review>
              <p class="text-sm font-semibold text-gray-900">Your review</p>
              <p
                v-if="mine.review.status === 'HIDDEN'"
                class="mt-2 rounded-md bg-amber-50 p-2 text-xs text-amber-800"
              >
                The store has hidden this review, so other shoppers can't see it.
              </p>
              <StarRating :value="mine.review.rating" class="mt-2" />
              <p v-if="mine.review.title" class="mt-1 font-medium text-gray-900">
                {{ mine.review.title }}
              </p>
              <p v-if="mine.review.body" class="mt-1 text-sm whitespace-pre-line text-gray-700">
                {{ mine.review.body }}
              </p>
              <div class="mt-3 flex gap-3 text-sm font-medium">
                <button
                  type="button"
                  data-edit
                  class="cursor-pointer text-primary hover:text-primary-dark"
                  @click="startEditing"
                >
                  Edit
                </button>
                <button
                  type="button"
                  data-delete
                  class="cursor-pointer text-red-600 hover:text-red-700"
                  @click="remove"
                >
                  Delete
                </button>
              </div>
            </div>

            <form v-else-if="showForm" novalidate class="space-y-4" @submit.prevent="submit">
              <p class="text-sm font-semibold text-gray-900">
                {{ mine.review ? "Edit your review" : "Write a review" }}
              </p>
              <fieldset>
                <legend class="text-sm font-medium text-gray-700">Your rating</legend>
                <div class="mt-1 flex gap-1" @mouseleave="hoverRating = null">
                  <label
                    v-for="star in 5"
                    :key="star"
                    class="cursor-pointer rounded has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary"
                    @mouseenter="hoverRating = star"
                  >
                    <input
                      v-model="form.rating"
                      type="radio"
                      name="rating"
                      :value="star"
                      class="sr-only"
                    />
                    <span class="sr-only">{{ star }} {{ star === 1 ? "star" : "stars" }}</span>
                    <svg
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                      class="size-8"
                      :class="
                        (hoverRating ?? form.rating ?? 0) >= star
                          ? 'text-[#DAA522]'
                          : 'text-gray-300'
                      "
                    >
                      <path fill-rule="evenodd" clip-rule="evenodd" :d="STAR_PATH" />
                    </svg>
                  </label>
                </div>
              </fieldset>
              <label class="block text-sm font-medium text-gray-700">
                Name shown with your review
                <input
                  v-model="form.authorName"
                  name="authorName"
                  type="text"
                  maxlength="40"
                  :class="inputClass"
                />
              </label>
              <label class="block text-sm font-medium text-gray-700">
                Title <span class="font-normal text-gray-500">(optional)</span>
                <input
                  v-model="form.title"
                  name="title"
                  type="text"
                  maxlength="120"
                  :class="inputClass"
                />
              </label>
              <label class="block text-sm font-medium text-gray-700">
                Your review <span class="font-normal text-gray-500">(optional)</span>
                <textarea
                  v-model="form.body"
                  name="body"
                  rows="4"
                  maxlength="2000"
                  :class="inputClass"
                />
              </label>
              <p v-if="formError" role="alert" class="text-sm text-red-600">{{ formError }}</p>
              <div class="flex items-center gap-3">
                <button
                  type="submit"
                  :disabled="saving"
                  class="cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-dark disabled:opacity-50"
                >
                  {{ mine.review ? "Update review" : "Post review" }}
                </button>
                <button
                  v-if="mine.review"
                  type="button"
                  data-cancel
                  class="cursor-pointer text-sm font-medium text-gray-600 hover:text-gray-900"
                  @click="editing = false"
                >
                  Cancel
                </button>
              </div>
            </form>

            <p v-else class="text-sm text-gray-700">
              You can review this once your order has been delivered.
            </p>
          </template>
        </div>
      </div>

      <div class="lg:col-span-2">
        <p v-if="listError" role="alert" class="rounded-md bg-red-50 p-4 text-sm text-red-700">
          Sorry, we couldn't load the reviews. Please try again.
        </p>
        <p v-else-if="count === 0" class="text-gray-500">No reviews yet.</p>
        <template v-else>
          <label
            v-if="total > 1"
            class="flex items-center justify-end gap-2 text-sm font-medium text-gray-700"
          >
            Sort by
            <select
              v-model="sort"
              class="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-900 shadow-sm focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            >
              <option value="newest">Newest</option>
              <option value="highest">Highest rated</option>
              <option value="lowest">Lowest rated</option>
            </select>
          </label>

          <ul class="mt-2 divide-y divide-gray-200">
            <li v-for="item in items" :key="item.id" data-review class="py-6">
              <p class="text-sm font-semibold text-gray-900">{{ item.authorName }}</p>
              <div class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                <span class="font-medium text-[#699C7C]">Verified purchase</span>
                <span aria-hidden="true">·</span>
                <time :datetime="item.createdAt">{{ formatDate(item.createdAt) }}</time>
              </div>
              <StarRating :value="item.rating" class="mt-2" />
              <h3 v-if="item.title" class="mt-2 font-semibold text-gray-900">{{ item.title }}</h3>
              <p
                v-if="item.body"
                data-review-body
                class="mt-1 text-sm whitespace-pre-line text-gray-700"
              >
                {{ item.body }}
              </p>
              <div
                v-if="item.reply"
                data-store-reply
                class="mt-3 rounded-md border-l-4 border-primary bg-gray-50 p-3 text-sm"
              >
                <p class="font-semibold text-gray-900">Reply from Kiranabar</p>
                <p class="mt-1 whitespace-pre-line text-gray-700">{{ item.reply }}</p>
              </div>
            </li>
          </ul>

          <button
            v-if="items.length < total"
            type="button"
            data-more-reviews
            :disabled="loadingMore"
            class="mt-4 cursor-pointer rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50"
            @click="showMore"
          >
            Show more reviews
          </button>
        </template>
      </div>
    </div>
  </section>
</template>
