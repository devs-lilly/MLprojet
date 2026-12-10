/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        glass: "#071012", panel: "#0C1719", raised: "#122124", grid: "#16292B", line: "#21393B",
        ink: "#E4F0EC", dim: "#8FA7A3", faint: "#5B7573",
        phosphor: "#6BF0A8", amber: "#FFB547", spectrum: "#5CC8FF", fault: "#FF6B6B",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "system-ui", "sans-serif"],
        body: ['"Newsreader Variable"', "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
