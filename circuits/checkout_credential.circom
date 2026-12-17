pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";

template CheckoutCredential() {
    signal input secret;
    signal input checkout;
    signal output credential;
    signal output tag;

    component enrollment = Poseidon(1);
    enrollment.inputs[0] <== secret;
    credential <== enrollment.out;

    component scopedTag = Poseidon(2);
    scopedTag.inputs[0] <== secret;
    scopedTag.inputs[1] <== checkout;
    tag <== scopedTag.out;
}

component main {public [checkout]} = CheckoutCredential();
