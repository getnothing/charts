import base from '@getnothing/oxfmt/oxfmtrc.json' with { type: 'json' };

// contract.json is written by `pnpm contract` and compared byte for byte by `contract --check`.
export default { ...base, ignorePatterns: [...base.ignorePatterns, 'contract.json', '.agents/**'] };
