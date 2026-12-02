/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172923",
        muted: "#65736b",
        line: "#e3eae6",
        canvas: "#f5f7f6",
        brand: {
          50: "#edf6f1",
          100: "#d9ebe1",
          200: "#b9d9c9",
          300: "#8fc1aa",
          400: "#61a98a",
          500: "#368b6b",
          600: "#176b55",
          700: "#145744",
          800: "#123c35",
          900: "#0b2924",
        },
        danger: "#b43b46",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Manrope", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: { DEFAULT: "8px", md: "10px", lg: "12px", xl: "16px" },
      boxShadow: {
        panel: "0 1px 2px rgba(18,60,53,.035), 0 5px 18px rgba(18,60,53,.035)",
        "panel-hover": "0 3px 8px rgba(18,60,53,.06), 0 16px 36px rgba(18,60,53,.09)",
        pop: "0 5px 12px rgba(18,60,53,.08), 0 22px 56px rgba(18,60,53,.16)",
      },
      keyframes: {
        "page-in": {
          from: { opacity: "0", transform: "translateY(5px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: { "page-in": "page-in .24s ease-out both" },
    },
  },
  plugins: [],
};