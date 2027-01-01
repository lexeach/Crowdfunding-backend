# Manual payment approval: zero-bonus fix

The Level 1 activation flow previously threw an error whenever a referral or co-referral bonus calculated to 0. That caused the entire payment-approval transaction to roll back, even when a zero reward was simply the configured outcome (for example, reward percentages set to 0).

Changes in `controllers/getLevel_income.js`:
- Non-finite or negative bonus values still throw and roll back.
- Exactly zero referral/co-referral bonus is logged and skipped.
- Level 1 activation and manual payment approval can continue when no bonus is payable.

If the business rules expect referral rewards, review `system_settings` values `is_notTurbo_per`, `SPONSOR_REWARD_PERCENT`, and `COREFFERAL_REWARD_PERCENT` in the live database. This code change does not invent or alter reward percentages.
