/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        lavender: { DEFAULT: "#6850C9", dark: "#5640AD", soft: "#E7DCF8" },
        midnight: "#29223E",
        sage: { DEFAULT: "#D5E9D9", dark: "#2F6B45" },
        cloud: "#F5F2FA",
        canvas: "#FAF9FC",
        line: "#ECE8F4",
        peach: "#FFDBBA",
        muted: "#716580",
      },
      fontFamily: { sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"] },
      borderRadius: { card: "24px", tile: "16px" },
      boxShadow: { soft: "0 8px 30px rgba(41,34,62,0.07)" },
    },
  },
  plugins: [],
};
