#![cfg(test)]

use cima_meta_vault::{Vault, VaultClient};
use soroban_sdk::{testutils::Address as _, token, Address, Env};

fn setup() -> (Env, Address, Address, Address, Address) {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let token_id = env.register_stellar_asset_contract_v2(admin.clone());
    let asset = token_id.address();
    let vault_id = env.register(Vault, (admin.clone(), asset.clone()));
    let issuer = token::StellarAssetClient::new(&env, &asset);
    issuer.mint(&alice, &100);
    issuer.mint(&admin, &100);
    (env, admin, alice, asset, vault_id)
}

#[test]
fn deposit_and_accrue_raise_position_and_share_price() {
    let (env, _admin, alice, _asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    assert_eq!(client.deposit(&alice, &100), 100);
    assert_eq!(client.shares(&alice), 100);
    client.accrue(&5);
    assert_eq!(client.price_per_share(), 10_500_000);
    assert_eq!(client.withdrawal_value(&alice), 105);
}

#[test]
fn accrue_transfers_from_admin_without_token_allowance() {
    let (env, _admin, alice, _asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    client.deposit(&alice, &100);
    assert!(client.try_accrue(&5).is_ok());
}

#[test]
fn accrue_rejects_missing_admin_authorization_without_changing_state() {
    let (env, _admin, alice, _asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    assert_eq!(client.deposit(&alice, &100), 100);
    env.mock_auths(&[]);
    assert!(client.try_accrue(&5).is_err());
    assert_eq!(client.shares(&alice), 100);
    assert_eq!(client.price_per_share(), 10_000_000);
}

#[test]
fn deposit_rejects_missing_owner_authorization_without_moving_tokens() {
    let (env, _admin, alice, asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    let token = token::Client::new(&env, &asset);
    let balance_before = token.balance(&alice);
    env.mock_auths(&[]);
    assert!(client.try_deposit(&alice, &10).is_err());
    assert_eq!(client.shares(&alice), 0);
    assert_eq!(token.balance(&alice), balance_before);
}

#[test]
fn accrue_rejects_an_empty_vault() {
    let (env, _admin, _alice, _asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    assert!(client.try_accrue(&5).is_err());
    assert_eq!(client.price_per_share(), 10_000_000);
}

#[test]
fn withdrawal_requires_the_share_owner_authorization() {
    let (env, _admin, alice, _asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    assert_eq!(client.deposit(&alice, &100), 100);
    env.mock_auths(&[]);
    assert!(client.try_withdraw(&alice, &10).is_err());
    env.mock_all_auths();
    assert_eq!(client.shares(&alice), 100);
    assert_eq!(client.withdrawal_value(&alice), 100);
}

#[test]
fn zero_shares_and_overdrawn_withdrawals_are_rejected_without_state_change() {
    let (env, _admin, alice, _asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    assert!(client.try_deposit(&alice, &0).is_err());
    assert_eq!(client.deposit(&alice, &100), 100);
    assert!(client.try_withdraw(&alice, &101).is_err());
    assert_eq!(client.shares(&alice), 100);
}

#[test]
fn withdrawal_returns_assets_and_burns_only_requested_shares() {
    let (env, _admin, alice, asset, vault_id) = setup();
    let client = VaultClient::new(&env, &vault_id);
    assert_eq!(client.deposit(&alice, &100), 100);
    client.withdraw(&alice, &40);
    assert_eq!(client.shares(&alice), 60);
    assert_eq!(token::Client::new(&env, &asset).balance(&alice), 40);
}
