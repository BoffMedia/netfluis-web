import { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models/base-item-kind';
import { ImageType } from '@jellyfin/sdk/lib/generated-client/models/image-type';
import { ItemFields } from '@jellyfin/sdk/lib/generated-client/models/item-fields';
import { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models/item-sort-by';
import { getImageApi } from '@jellyfin/sdk/lib/utils/api/image-api';
import { getShowApi } from '@jellyfin/sdk/lib/utils/api/show-api';
import InfoOutlined from '@mui/icons-material/InfoOutlined';
import PlayArrow from '@mui/icons-material/PlayArrow';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import React, { type FC, useCallback } from 'react';

import { playbackManager } from 'components/playback/playbackmanager';
import { appRouter } from 'components/router/appRouter';
import { useApi } from 'hooks/useApi';
import { useGetItems } from 'hooks/useFetchItems';
import globalize from 'lib/globalize';
import type { ParentId } from 'types/library';

interface LibraryHeroProps {
    parentId: ParentId
    itemType: BaseItemKind
}

/** Artwork banner over a Películas or Series library: one title from it, with Play and More info. */
const LibraryHero: FC<LibraryHeroProps> = ({ parentId, itemType }) => {
    const { api, user } = useApi();
    const { data } = useGetItems({
        parentId: parentId ?? undefined,
        recursive: true,
        includeItemTypes: [ itemType ],
        sortBy: [ ItemSortBy.Random ],
        imageTypes: [ ImageType.Backdrop ],
        enableImageTypes: [ ImageType.Backdrop, ImageType.Logo ],
        imageTypeLimit: 1,
        fields: [ ItemFields.Overview, ItemFields.Genres ],
        limit: 1,
        enableTotalRecordCount: false
    });
    const item = data?.Items?.[0];

    const onPlay = useCallback(async () => {
        if (!api || !item) return;
        let target = item;
        if (item.Type === BaseItemKind.Series && item.Id) {
            // Series play where the person left off.
            const next = await getShowApi(api).getNextUp({ seriesId: item.Id, userId: user?.Id, limit: 1 }).catch(() => null);
            target = next?.data.Items?.[0] ?? item;
        }
        await playbackManager.play({ items: [ target ], startPositionTicks: target.UserData?.PlaybackPositionTicks || 0 });
    }, [ api, item, user?.Id ]);

    const onInfo = useCallback(() => {
        if (item?.Id) appRouter.showItem(item.Id, item.ServerId);
    }, [ item ]);

    if (!api || !item?.Id || !item.BackdropImageTags?.length) return null;

    const backdrop = getImageApi(api).getItemImageUrlById(item.Id, ImageType.Backdrop, {
        tag: item.BackdropImageTags[0], maxWidth: 1920, quality: 90
    });
    const logoTag = item.ImageTags?.Logo;
    const logo = logoTag ? getImageApi(api).getItemImageUrlById(item.Id, ImageType.Logo, { tag: logoTag, maxWidth: 700 }) : null;
    const meta = [ item.ProductionYear, item.OfficialRating, ...(item.Genres ?? []).slice(0, 2) ].filter(Boolean).join('   ·   ');

    return (
        <Box
            component='section'
            className='padded-left padded-right'
            sx={{
                position: 'relative',
                isolation: 'isolate',
                display: 'flex',
                alignItems: 'flex-end',
                minHeight: 'clamp(20em, 46vh, 30em)',
                mb: 1,
                color: '#fff',
                overflow: 'hidden',
                '&::after': {
                    content: '""',
                    position: 'absolute',
                    inset: 0,
                    zIndex: -1,
                    background: 'linear-gradient(90deg, rgb(19 19 19 / 90%) 0%, rgb(19 19 19 / 45%) 40%, transparent 75%),'
                        + ' linear-gradient(0deg, #131313 0%, transparent 55%)'
                }
            }}
        >
            <Box
                component='img'
                src={backdrop}
                alt=''
                sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center 30%', zIndex: -2 }}
            />
            <Box sx={{ width: { xs: '100%', md: 'min(44vw, 36em)' }, py: 3 }}>
                {logo ? (
                    <Box
                        component='img'
                        src={logo}
                        alt={item.Name ?? ''}
                        sx={{ display: 'block', maxWidth: '100%', maxHeight: '7em', mb: 1.5, filter: 'drop-shadow(0 2px 6px rgb(0 0 0 / 45%))' }}
                    />
                ) : (
                    <Typography variant='h3' component='h2' sx={{ fontWeight: 800, letterSpacing: '-0.035em', mb: 1 }}>
                        {item.Name}
                    </Typography>
                )}
                <Typography sx={{ fontWeight: 600, color: '#e0e0e0', whiteSpace: 'pre-wrap' }}>{meta}</Typography>
                <Typography
                    sx={{
                        mt: 1, mb: 2, color: '#e6e6e6', lineHeight: 1.45,
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden'
                    }}
                >
                    {item.Overview}
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button
                        variant='contained'
                        startIcon={<PlayArrow />}
                        onClick={onPlay}
                        sx={{ bgcolor: '#fff', color: '#131313', fontWeight: 700, '&:hover': { bgcolor: '#d9d9d9' } }}
                    >
                        {globalize.translate('Play')}
                    </Button>
                    <Button
                        variant='contained'
                        startIcon={<InfoOutlined />}
                        onClick={onInfo}
                        sx={{ bgcolor: 'rgb(110 110 110 / 70%)', color: '#fff', fontWeight: 700, '&:hover': { bgcolor: 'rgb(110 110 110 / 45%)' } }}
                    >
                        {globalize.translate('NetfluisMoreInfo')}
                    </Button>
                </Box>
            </Box>
        </Box>
    );
};

export default LibraryHero;
