# Referral Reward Business Rule Fix

## Confirmed rule
Every user whose ID is used as the registrant's direct Referral ID receives the configured `system_settings.SPONSOR_REWARD_PERCENT` reward, regardless of the referrer's Turbo status or active Level 1 status.

## Implementation
- Level 1 direct referral reward reads `SPONSOR_REWARD_PERCENT` and calculates that percentage of the activation amount.
- `is_notTurbo_per` is no longer used for direct referral rewards.
- The referral calculation no longer diverts the difference into `turbo_income`.
- Co-referral calculation remains separate and continues to use `COREFERAL_REWARD_PERCENT` / its existing eligibility logic. A zero co-referral reward is skipped without blocking activation.
- Existing zero-value bonus handling is retained.

## Deployment note
Deploy this backend change, then approve the existing pending payment again. Confirm the request status changes and the direct referrer receives the expected referral transaction. This code change does not retroactively credit a referral bonus for any earlier failed/rolled-back approval; approve the pending request after deployment.
