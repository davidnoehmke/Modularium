alter table licensing.contracts drop constraint contracts_domain_check,
add constraint contracts_domain_check check(length(domain)<=253 and domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?[.])+[a-z]{2,63}$');
