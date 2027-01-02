// Tes unit: modul murni, jalan di Node tanpa browser. Tes di browser ada di tests/e2e.
export default {
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
  },
};
