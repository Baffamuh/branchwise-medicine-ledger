# Branchwise Medicine Ledger

I want to create a business Management Software for UAS Rahama pharmaceutical LTD where they will managing their products it should have a features that allows adding inventories and sale printing branded receipt and adding branches you know better than me on how you will prepare it but I want it to be very good and professional please

Build the U.A.S RAHAMAH PHARMACEUTICALS software with fully functional Product Management, Stock/Batch Management, and POS modules.

1. Product Management: Create forms to add, edit, search, and manage medicines with brand name, generic name, category, SKU, pack size, selling price (₦), and reorder threshold. Enforce unique SKUs and required-field validation.

2. Stock & Batch Management: Allow staff to receive stock by selecting product and branch, entering batch number, quantity, purchase cost, and expiry date. Track inventory by branch and batch, prevent expired stock sales, prioritize FEFO (First Expiry, First Out), and generate low-stock alerts.

3. POS & Checkout: Build an interactive sales screen with branch selection, product search, cart management, quantity controls, automatic price calculations, and Cash, Card, and Bank Transfer payment options. Validate available stock before checkout.

4. Sales & Receipts: On successful checkout, automatically deduct stock from the correct branch and batches, save the transaction, generate a unique reference number, and produce a professional printable U.A.S RAHAMAH PHARMACEUTICALS receipt. Include receipt history, printing, and PDF download.

Technical requirements: Integrate everything with the database, authentication, branch system, and backend functions. Implement real-time inventory updates, transaction history, data validation, error handling, and role-based permissions. Ensure mobile and desktop responsiveness.

Important: Do not introduce fake data. Build actual working screens and connect every form, button, calculation, and transaction to the backend.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://branchwise-medicine-ledger.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/150c7fd6-f411-44db-9fbd-a9d6edfcc30e).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
