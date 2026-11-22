
module.exports = {
  overrides: [
    {
      files: ["*.ts", "*.tsx"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["@md/components/*/*/*"],
                message: "Deep imports are not allowed. Please import from a flat component subpath (e.g. @md/components/button) or the package root.",
              },
            ],
          },
        ],
      },
    },
  ],
};
