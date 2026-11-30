/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#17212b",
        muted: "#657286",
        line: "#e2e7ed",
        canvas: "#f5f7f9",
        brand: {
          50: "#eef6f2",
          100: "#d8e9e0",
          600: "#276b56",
          700: "#1e5544",
          800: "#173f33",
        },
        danger: "#a42d38",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Manrope", "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: { DEFAULT: "6px", md: "6px", lg: "8px" },
      boxShadow: { panel: "0 1px 2px rgba(23,33,43,.06)" },
    },
  },
  plugins: [],
};
