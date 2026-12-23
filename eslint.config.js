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
        ...['name.name', 'name.property.name'].map((path) => ({
          selector: `JSXOpeningElement[${path}=/^(ScrollView|FlatList|SectionList)$/]:not(:has(JSXAttribute[name.name=/^shows(Vertical|Horizontal)ScrollIndicator$/][value.expression.value=false]))`,
          message:
            'Scrollable lists must hide the native scroll bar: add showsVerticalScrollIndicator={false} (showsHorizontalScrollIndicator={false} for horizontal lists).',
        })),
      ],
    },
  },
]);
