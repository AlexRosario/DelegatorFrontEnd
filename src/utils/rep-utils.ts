import type { CongressMember } from '../types';

/** "Senator · NY · Democrat" or "Representative · NY-12 · Republican". */
export const repRoleLine = (member: CongressMember) => {
	const isHouse = member.area === 'US House';
	const place = isHouse && member.district ? `${member.state}-${member.district}` : member.state;
	return [isHouse ? 'Representative' : 'Senator', place, member.party].filter(Boolean).join(' · ');
};
