<script setup lang="ts">
import { parseRichText, type RichInline } from "~/utils/rich-text";

/**
 * Text with the simple formatting staff type into descriptions (see
 * utils/rich-text). Rendered element by element, never as raw HTML.
 */
const props = defineProps<{ text: string }>();
const blocks = computed(() => parseRichText(props.text));

function tagFor(part: RichInline): string {
  return part.bold ? "strong" : part.italic ? "em" : "span";
}
</script>

<template>
  <div class="space-y-3">
    <template v-for="(block, b) in blocks" :key="b">
      <h3 v-if="block.kind === 'heading'" class="pt-1 font-semibold text-gray-900">
        <template v-for="(part, i) in block.content" :key="i">
          <component :is="tagFor(part)" :class="{ italic: part.bold && part.italic }">{{
            part.text
          }}</component>
        </template>
      </h3>
      <component
        :is="block.ordered ? 'ol' : 'ul'"
        v-else-if="block.kind === 'list'"
        :class="block.ordered ? 'list-decimal' : 'list-disc'"
        class="space-y-1 pl-5"
      >
        <li v-for="(item, i) in block.items" :key="i">
          <template v-for="(part, j) in item" :key="j">
            <component :is="tagFor(part)" :class="{ italic: part.bold && part.italic }">{{
              part.text
            }}</component>
          </template>
        </li>
      </component>
      <p v-else>
        <template v-for="(line, i) in block.lines" :key="i">
          <br v-if="i > 0" />
          <template v-for="(part, j) in line" :key="j">
            <component :is="tagFor(part)" :class="{ italic: part.bold && part.italic }">{{
              part.text
            }}</component>
          </template>
        </template>
      </p>
    </template>
  </div>
</template>
