---
title: Import
description: Bring your bank statement into an account, or move your whole spreadsheet into mifik with the official template.
---

## What it is for {#purpose}

Import saves you from typing one by one the transactions you already have somewhere else. There are two ways: your bank's statement (cartola), for one account, and the mifik template, to bring everything at once (accounts, transactions, instalments, debts, fixed expenses and savings).

## What you see {#overview}

![The Import screen with the template and the list of accounts](shot:import/overview)

At the top, the template card to download or upload it. Below, your active accounts: tap one to import something into that account only.

## How to do it {#how}

### Import your bank statement {#statement}

1. Tap the account and choose **Import bank statement**.
2. Upload the `.xlsx` or `.csv` file you downloaded from your bank.
3. Check what each column is: date, description, amount, debit or credit. mifik guesses it and you can change it.
4. Rows that can't be read are marked and left out.
5. Tap **Import**.

### Use the mifik template {#template}

1. Tap **Download template**: empty, or with your current data.
2. Fill in the sheets in Excel. The Instructions sheet explains each column.
3. Tap **Upload template**: you will see what will be created and any problem, row by row.
4. Choose **Add** to add what is new, or **Replace everything** to leave your account exactly as the file.

### Choose how the balance counts {#balance}

For each account in the file you choose whether your current balance **already includes** those transactions (today's balance doesn't change) or whether they should be **added**.

## Good to know {#good-to-know}

- mifik doesn't detect duplicates: if you upload the same file twice, it is imported twice.
- **Replace everything** deletes your data before loading the file. It asks you to type REEMPLAZAR to confirm.
- The old `.xls` format can't be read: save it as `.xlsx` or `.csv`.

## Related {#related}

- [Transactions](help:transactions)
- [Accounts](help:accounts)
