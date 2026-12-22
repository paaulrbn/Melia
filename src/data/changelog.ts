import {
  AppWindow,
  ArrowLeftRight,
  ChevronsUpDown,
  CircleAlert,
  Clapperboard,
  Download,
  FilePlus,
  FolderSync,
  Hash,
  Images,
  KeyRound,
  LayoutGrid,
  LockKeyhole,
  ListVideo,
  Maximize2,
  MonitorPlay,
  Palette,
  PanelLeft,
  Play,
  Search,
  SearchCheck,
  Settings,
  ShieldCheck,
  Sparkles,
  TimerOff,
  Zap,
} from 'lucide-react';
import { ChangelogRelease } from '../types';

export const LATEST_CHANGELOG: ChangelogRelease = {
  version: '0.6.1',
  groups: [
    {
      title: 'Améliorations',
      items: [
        { icon: CircleAlert, text: 'Quand un téléchargement s’interrompt, la raison est affichée' },
        { icon: FolderSync, text: 'Un téléchargement en pause reprend où il en était, même après un changement de dossier' },
      ],
    },
    {
      title: 'Corrections de bugs',
      items: [
        { icon: ListVideo, text: '« Télécharger la saison » fonctionne aussi pour les saisons qui n’étaient pas suivies' },
        { icon: Clapperboard, text: 'Un téléchargement automatique n’est plus oublié quand Melia est fermé' },
        { icon: Play, text: 'Les films dont le titre contient des points de suspension peuvent être recherchés et lus' },
        { icon: ShieldCheck, text: 'Plusieurs petites corrections et une sécurité renforcée' },
      ],
    },
  ],
};

const RELEASE_0_6_0: ChangelogRelease = {
  version: '0.6.0',
  groups: [
    {
      title: 'Nouveautés',
      items: [
        { icon: Palette, text: 'Des fonds animés au choix dans les réglages, qui prennent les couleurs de l’affiche survolée' },
        { icon: Images, text: 'Choisissez une autre affiche pour chaque film et chaque série' },
        { icon: Sparkles, text: 'Une nouvelle icône' },
        { icon: Play, text: 'Choisissez dans les réglages le lecteur qui ouvre les vidéos' },
      ],
    },
    {
      title: 'Améliorations',
      items: [
        { icon: Search, text: 'Quand le menu latéral est masqué, la recherche se réduit à une loupe et les onglets se replient en menu' },
        { icon: AppWindow, text: 'Un en-tête retravaillé' },
        { icon: KeyRound, text: 'La clé TMDB peut être incluse dans le lien de configuration' },
        { icon: LockKeyhole, text: 'Les liens de configuration sont mieux protégés' },
      ],
    },
    {
      title: 'Corrections de bugs',
      items: [
        { icon: MonitorPlay, text: 'Un message s’affiche quand la vidéo ne peut pas être ouverte, au lieu de ne rien faire' },
        { icon: Play, text: 'Sur Mac, la vidéo s’ouvre dans VLC ou mpv quand IINA n’est pas installé' },
        { icon: ChevronsUpDown, text: 'Sur Windows, les listes de choix sont lisibles' },
      ],
    },
  ],
};

const RELEASE_0_5_0: ChangelogRelease = {
  version: '0.5.0',
  groups: [
    {
      title: 'Nouveautés',
      items: [
        { icon: Sparkles, text: 'Une interface entièrement redessinée' },
        { icon: PanelLeft, text: 'Un menu sur le côté pour passer d’une catégorie à l’autre, que vous pouvez élargir ou masquer' },
        { icon: LayoutGrid, text: 'De nouvelles catégories de films : en téléchargement, bientôt disponibles et introuvables' },
        { icon: Maximize2, text: 'Les films et les séries s’ouvrent en pleine page' },
        { icon: ArrowLeftRight, text: 'Retour et avance avec la souris, le trackpad ou le clavier' },
        { icon: Search, text: 'La recherche s’ouvre au clavier avec ⌘K sur Mac, Ctrl K sur Windows' },
        { icon: Clapperboard, text: 'Le nom du réalisateur et un lien Letterboxd sur la fiche des films' },
      ],
    },
    {
      title: 'Améliorations',
      items: [
        { icon: Zap, text: 'Les affiches et les fiches s’affichent plus vite' },
        { icon: FilePlus, text: 'Après l’ajout d’un film ou d’une série, sa fiche s’ouvre directement' },
        { icon: Download, text: 'Une page Téléchargements plus lisible' },
        { icon: ShieldCheck, text: 'Une confirmation est demandée avant chaque annulation de téléchargement' },
        { icon: TimerOff, text: 'Le temps restant des téléchargements n’est plus affiché' },
        { icon: Settings, text: 'Une page Paramètres plus simple, avec les dossiers proposés dans une liste' },
      ],
    },
    {
      title: 'Corrections de bugs',
      items: [
        { icon: SearchCheck, text: 'Un film continue d’être recherché après un changement de qualité' },
        { icon: ListVideo, text: 'Les épisodes d’une série tout juste ajoutée finissent bien par s’afficher' },
        { icon: Hash, text: 'Les tailles et les vitesses s’écrivent avec une virgule' },
      ],
    },
  ],
};

const RELEASE_0_5_1: ChangelogRelease = {
  version: '0.5.1',
  groups: [
    {
      title: 'Nouveautés',
      items: [
        { icon: AppWindow, text: 'Sur Windows, une nouvelle barre de titre intégrée à l’application' },
      ],
    },
  ],
};

export const OLDER_CHANGELOGS: readonly ChangelogRelease[] = [RELEASE_0_6_0, RELEASE_0_5_1, RELEASE_0_5_0];
