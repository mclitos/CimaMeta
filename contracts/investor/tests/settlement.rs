use cima_meta_investor::{Investor, InvestorClient, InvestorError};
use cima_meta_vault::{Vault, VaultClient};
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    token, Address, Env, IntoVal, Val, Vec,
};

const U: i128 = 10_000_000;

fn call<'a>(
    contract: &'a Address,
    fn_name: &'a str,
    args: Vec<Val>,
    sub_invokes: &'a [MockAuthInvoke<'a>],
) -> MockAuthInvoke<'a> {
    MockAuthInvoke {
        contract,
        fn_name,
        args,
        sub_invokes,
    }
}

#[test]
fn scoped_auth_and_sac_settlement() {
    let e = Env::default();
    let admin = Address::generate(&e);
    let user = Address::generate(&e);
    let stranger = Address::generate(&e);
    let sac = e
        .register_stellar_asset_contract_v2(admin.clone())
        .address();
    let v = e.register(Vault, (admin.clone(), sac.clone()));
    let i = e.register(Investor, (v.clone(),));
    let asset = token::Client::new(&e, &sac);
    let vault = VaultClient::new(&e, &v);
    let investor = InvestorClient::new(&e, &i);
    e.mock_all_auths();
    let issuer = token::StellarAssetClient::new(&e, &sac);
    issuer.mint(&user, &(100 * U));
    issuer.mint(&admin, &(5 * U));
    e.mock_auths(&[]);
    let state = || {
        (
            investor.position(&user),
            asset.balance(&user),
            asset.balance(&admin),
            asset.balance(&v),
        )
    };
    let empty = ((0, U, 0), 100 * U, 5 * U, 0);
    assert_eq!(state(), empty);

    let args: Vec<Val> = (&user, 100 * U).into_val(&e);
    let bare_deposit = [call(&v, "deposit", args.clone(), &[])];
    let partial = call(&i, "invest", args.clone(), &bare_deposit);
    assert!(matches!(
        investor
            .mock_auths(&[MockAuth {
                address: &user,
                invoke: &partial
            }])
            .try_invest(&user, &(100 * U)),
        Err(Ok(InvestorError::VaultCallFailed))
    ));
    assert_eq!(state(), empty);
    let pay = [call(
        &sac,
        "transfer",
        (&user, &v, 100 * U).into_val(&e),
        &[],
    )];
    let deposit = [call(&v, "deposit", args.clone(), &pay)];
    let invest = call(&i, "invest", args, &deposit);
    assert_eq!(
        investor
            .mock_auths(&[MockAuth {
                address: &user,
                invoke: &invest
            }])
            .invest(&user, &(100 * U)),
        100 * U
    );
    assert_eq!(asset.allowance(&user, &v), 0);
    let before = ((100 * U, U, 100 * U), 0, 5 * U, 100 * U);
    assert_eq!(state(), before);

    let yield_pay = [call(
        &sac,
        "transfer",
        (&admin, &v, 5 * U).into_val(&e),
        &[],
    )];
    let accrue = call(&v, "accrue", (5 * U,).into_val(&e), &yield_pay);
    assert!(vault
        .mock_auths(&[MockAuth {
            address: &stranger,
            invoke: &accrue
        }])
        .try_accrue(&(5 * U))
        .is_err());
    assert_eq!(state(), before);
    vault
        .mock_auths(&[MockAuth {
            address: &admin,
            invoke: &accrue,
        }])
        .accrue(&(5 * U));
    assert_eq!(asset.allowance(&admin, &v), 0);
    let earned = ((100 * U, 10_500_000, 105 * U), 0, 0, 105 * U);
    assert_eq!(state(), earned);
    assert!(vault
        .mock_auths(&[MockAuth {
            address: &admin,
            invoke: &accrue
        }])
        .try_accrue(&(5 * U))
        .is_err());
    assert_eq!(state(), earned);

    let withdraw = call(&v, "withdraw", (&user, 40 * U).into_val(&e), &[]);
    assert!(vault
        .mock_auths(&[MockAuth {
            address: &stranger,
            invoke: &withdraw
        }])
        .try_withdraw(&user, &(40 * U))
        .is_err());
    assert_eq!(state(), earned);
    vault
        .mock_auths(&[MockAuth {
            address: &user,
            invoke: &withdraw,
        }])
        .withdraw(&user, &(40 * U));
    assert_eq!(state(), ((60 * U, 10_500_000, 63 * U), 42 * U, 0, 63 * U));
}

#[test]
fn missing_vault_maps_position_failure_to_contract_error() {
    let e = Env::default();
    let missing_vault = Address::generate(&e);
    let investor_id = e.register(Investor, (missing_vault,));
    let user = Address::generate(&e);
    let investor = InvestorClient::new(&e, &investor_id);
    assert!(matches!(
        investor.try_position(&user),
        Err(Ok(InvestorError::VaultCallFailed))
    ));
}
