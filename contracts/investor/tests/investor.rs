#![cfg(test)]

use cima_meta_investor::{Investor, InvestorClient, InvestorError};
use cima_meta_vault::{Vault, VaultClient};
use soroban_sdk::{testutils::Address as _, token, Address, Env};

#[test]
fn exposes_configured_vault_id_for_frontend_validation() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let asset = env
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    let vault_id = env.register(Vault, (admin, asset));
    let investor_id = env.register(Investor, (vault_id.clone(),));
    let investor = InvestorClient::new(&env, &investor_id);

    assert_eq!(investor.vault_id(), vault_id);
}

#[test]
fn invest_accrue_and_read_the_100_to_105_example() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);
    let token_id = env.register_stellar_asset_contract_v2(admin.clone());
    let asset = token_id.address();
    let vault_id = env.register(Vault, (admin.clone(), asset.clone()));
    let investor_id = env.register(Investor, (vault_id.clone(),));
    let vault = VaultClient::new(&env, &vault_id);
    let investor = InvestorClient::new(&env, &investor_id);
    let issuer = token::StellarAssetClient::new(&env, &asset);
    issuer.mint(&user, &100);
    issuer.mint(&admin, &5);

    assert_eq!(investor.invest(&user, &100), 100);
    vault.accrue(&5);
    assert_eq!(investor.position(&user), (100, 10_500_000, 105));
}

#[test]
fn invest_rejects_missing_user_authorization() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);
    let token_id = env.register_stellar_asset_contract_v2(admin.clone());
    let asset = token_id.address();
    let vault_id = env.register(Vault, (admin, asset.clone()));
    let investor_id = env.register(Investor, (vault_id,));
    let investor = InvestorClient::new(&env, &investor_id);
    token::StellarAssetClient::new(&env, &asset).mint(&user, &100);

    env.mock_auths(&[]);
    assert!(investor.try_invest(&user, &10).is_err());
    assert_eq!(investor.position(&user), (0, 10_000_000, 0));
}

#[test]
fn failed_investment_returns_a_typed_error_without_creating_a_position() {
    let env = Env::default();
    env.mock_all_auths();
    let admin = Address::generate(&env);
    let user = Address::generate(&env);
    let token_id = env.register_stellar_asset_contract_v2(admin.clone());
    let vault_id = env.register(Vault, (admin, token_id.address()));
    let investor_id = env.register(Investor, (vault_id,));
    let investor = InvestorClient::new(&env, &investor_id);

    assert!(matches!(
        investor.try_invest(&user, &0),
        Err(Ok(InvestorError::VaultCallFailed))
    ));
    assert_eq!(investor.position(&user), (0, 10_000_000, 0));
}
