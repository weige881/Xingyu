import records from '../../data/catalog.json' with {type:'json'}
import coords from '../../data/geo.json' with {type:'json'}
import photos from '../../data/credits.json' with {type:'json'}
import cities from '../../data/cities.json' with {type:'json'}
import stations from '../../data/stations.json' with {type:'json'}
import rail from '../../data/rail.json' with {type:'json'}
import maps from '../../data/maps.json' with {type:'json'}
export default {catalog:records,geo:coords,credits:photos,cities,stations,rail,maps}
