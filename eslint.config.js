// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', 'website/*'],
  },
  {
    // The native scroll bar must never show (Android and iOS).
    files: ['src/**/*.tsx'],
    ignores: ['**/__tests__/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...['name.name', 'name.property.name'].flatMap((path) => {
          const list = `JSXOpeningElement[${path}=/^(ScrollView|FlatList|SectionList)$/]`;
          const attr = (name, value = '') => `JSXAttribute[name.name='${name}']${value}`;
          const hides = (axis) => attr(`shows${axis}ScrollIndicator`, '[value.expression.value=false]');
          const horizontalOn = `${attr('horizontal', '[value=null]')}, > ${attr('horizontal', '[value.expression.value=true]')}`;
          // `:has(> ...)` looks at the element's own attributes only, not at nested lists.
          return [
            {
              // Vertical lists (also horizontal={false}) need the vertical bar hidden.
              selector: `${list}:not(:has(> ${horizontalOn})):not(:has(> ${hides('Vertical')}))`,
              message: 'Scrollable lists must hide the native scroll bar: add showsVerticalScrollIndicator={false}.',
            },
            {
              // Horizontal lists need the horizontal bar hidden. A dynamic horizontal={expr}
              // counts as both, so it needs both props.
              selector: `${list}:has(> ${attr('horizontal')}):not(:has(> ${attr('horizontal', '[value.expression.value=false]')})):not(:has(> ${hides('Horizontal')}))`,
              message: 'Horizontal lists must hide the native scroll bar: add showsHorizontalScrollIndicator={false}.',
            },
          ];
        }),
      ],
    },
  },
]);
