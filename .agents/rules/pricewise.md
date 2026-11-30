# PriceWise LK Redesign - Non-Negotiable Rules

- Keep the existing tech stack. Add a dependency only if you explain why and the user approves it.
- Do not break routes, search, filters, price comparison, categories, supermarket integrations, data collection, GitHub Actions or Cloudflare deployment.
- No database schema changes or destructive operations without user approval.
- Never expose a service-role key or other secret to the browser. If a public Supabase key is used in the browser, check that Row Level Security protects the data. Report problems; do not silently change policies.
- Never invent products, prices, discounts, ratings, reviews, testimonials, customer numbers, statistics, partnerships, contact details or social links. If real data is missing, hide that element.
- No dead buttons, placeholder links or fake login.
- Work on a new Git branch. Do not push to the main branch or deploy.
- Never claim a test passed unless you ran it. Report what you could not verify.
