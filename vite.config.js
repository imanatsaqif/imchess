import vue from '@vitejs/plugin-vue'

export default {
  // Relative base so the build works under https://<user>.github.io/imchess/
  base: './',
  plugins: [vue()],
  build: { rolldownOptions: { input: ['index.html', 'engine-test.html'] } },
}
