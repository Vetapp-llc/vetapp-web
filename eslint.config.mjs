import nextVitals from "eslint-config-next/core-web-vitals";

export default [
  ...nextVitals,
  {
    // Keep legacy dashboard patterns visible while making the upgraded lint command usable.
    files: [
      "src/app/*/dashboard/page.tsx",
      "src/components/dashboard/{PetDetailModal,VisitBuilder,shared}.tsx",
      "src/components/dashboard/views/ClinicViews.tsx",
      "src/lib/hooks/useBackClose.ts",
    ],
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/refs": "warn",
    },
  },
];
