#![no_std]

use soroban_sdk::{
    contract, contractclient, contracterror, contractimpl, contracttype, Address, Env,
};

#[contractclient(name = "VaultClient")]
pub trait VaultInterface {
    fn deposit(env: Env, user: Address, amount: i128) -> i128;
    fn shares(env: Env, user: Address) -> i128;
    fn price_per_share(env: Env) -> i128;
    fn withdrawal_value(env: Env, user: Address) -> i128;
}

#[contracterror]
#[repr(u32)]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum InvestorError {
    VaultCallFailed = 1,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Vault,
}

/// Client contract that invests into a Cima Meta vault and reports positions.
#[contract]
pub struct Investor;

#[contractimpl]
impl Investor {
    /// Initializes this investor with the vault contract address.
    pub fn __constructor(env: Env, vault: Address) {
        env.storage().instance().set(&DataKey::Vault, &vault);
    }

    /// Returns the configured vault address for frontend configuration validation.
    pub fn vault_id(env: Env) -> Address {
        vault(&env)
    }

    /// Invests `amount` for `user` and returns shares minted by the vault.
    pub fn invest(env: Env, user: Address, amount: i128) -> Result<i128, InvestorError> {
        user.require_auth();
        match VaultClient::new(&env, &vault(&env)).try_deposit(&user, &amount) {
            Ok(Ok(shares)) => Ok(shares),
            _ => Err(InvestorError::VaultCallFailed),
        }
    }

    /// Returns (shares, scaled price per share, asset value) for `user`.
    pub fn position(env: Env, user: Address) -> Result<(i128, i128, i128), InvestorError> {
        let client = VaultClient::new(&env, &vault(&env));
        let shares = match client.try_shares(&user) {
            Ok(Ok(value)) => value,
            _ => return Err(InvestorError::VaultCallFailed),
        };
        let price = match client.try_price_per_share() {
            Ok(Ok(value)) => value,
            _ => return Err(InvestorError::VaultCallFailed),
        };
        let value = match client.try_withdrawal_value(&user) {
            Ok(Ok(value)) => value,
            _ => return Err(InvestorError::VaultCallFailed),
        };
        Ok((shares, price, value))
    }
}

fn vault(env: &Env) -> Address {
    env.storage()
        .instance()
        .get(&DataKey::Vault)
        .expect("investor is not initialized")
}
